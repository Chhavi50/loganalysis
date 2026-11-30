"""Authentication API routes: register, login, logout, profile, password change & reset."""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator

from app.auth import (
    clear_session_cookie,
    generate_token,
    get_current_user,
    hash_password,
    hash_token,
    issue_session_cookie,
    sanitize_user,
    verify_password,
)
from app.config import settings
from app.database import (
    create_password_reset_token,
    create_user,
    get_password_reset_token,
    get_user_by_email,
    get_user_by_id,
    mark_password_reset_token_used,
    revoke_session,
    revoke_user_sessions,
    update_user_password,
    update_user_profile,
)

auth_router = APIRouter(prefix="/api/auth", tags=["Authentication"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_password_strength(pw: str) -> str:
    if len(pw) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if not any(c.isalpha() for c in pw) or not any(c.isdigit() for c in pw):
        raise ValueError("Password must include at least one letter and one number.")
    return pw


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    accept_terms: bool = True

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_pw(cls, v: str) -> str:
        return _validate_password_strength(v)


class LoginRequest(BaseModel):
    email: str
    password: str
    remember_me: bool = False


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_pw(cls, v: str) -> str:
        return _validate_password_strength(v)


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_pw(cls, v: str) -> str:
        return _validate_password_strength(v)


@auth_router.post("/register", status_code=201)
async def register(payload: RegisterRequest, response: Response):
    if not payload.accept_terms:
        raise HTTPException(status_code=400, detail="You must accept the Terms & Conditions to register.")

    existing = get_user_by_email(payload.email)
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    now_iso = datetime.now(timezone.utc).isoformat()
    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    pw_hash = hash_password(payload.password)
    user = create_user(
        user_id=user_id,
        full_name=payload.full_name.strip(),
        email=payload.email,
        password_hash=pw_hash,
        now_iso=now_iso,
    )
    issue_session_cookie(response, user_id=user_id, remember_me=False)
    return {"user": user, "message": "Account created successfully."}


@auth_router.post("/login")
async def login(payload: LoginRequest, response: Response):
    email = payload.email.strip().lower()
    user = get_user_by_email(email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    issue_session_cookie(response, user_id=user["id"], remember_me=payload.remember_me)
    return {"user": sanitize_user(user), "message": "Signed in successfully."}


@auth_router.post("/logout")
async def logout(request: Request, response: Response):
    raw_token = request.cookies.get(settings.session_cookie_name)
    if raw_token:
        revoke_session(hash_token(raw_token))
    clear_session_cookie(response)
    return {"status": "success", "message": "Logged out successfully."}


@auth_router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}


@auth_router.put("/profile")
async def update_profile(payload: ProfileUpdateRequest, current_user: dict = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    updated = update_user_profile(current_user["id"], payload.full_name.strip(), now_iso)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"user": sanitize_user(updated), "message": "Profile updated."}


@auth_router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest, request: Request, current_user: dict = Depends(get_current_user)
):
    user_record = get_user_by_id(current_user["id"])
    if not user_record or not verify_password(payload.current_password, user_record["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    now_iso = datetime.now(timezone.utc).isoformat()
    update_user_password(current_user["id"], hash_password(payload.new_password), now_iso)

    raw_token = request.cookies.get(settings.session_cookie_name)
    current_hash = hash_token(raw_token) if raw_token else None
    revoke_user_sessions(current_user["id"], except_token_hash=current_hash)
    return {"status": "success", "message": "Password changed successfully."}


@auth_router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    """
    Generate a time-limited reset token (stored only as SHA-256 hash) without revealing
    whether the email address is registered.
    """
    email = payload.email.strip().lower()
    user = get_user_by_email(email)
    smtp_configured = bool(settings.smtp_host and settings.smtp_from_email)

    if user:
        raw_reset_token = generate_token()
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(seconds=settings.reset_token_ttl_seconds)).isoformat()
        create_password_reset_token(
            token_id=f"rst_{uuid.uuid4().hex[:12]}",
            user_id=user["id"],
            token_hash=hash_token(raw_reset_token),
            created_at=now.isoformat(),
            expires_at=expires_at,
        )

    return {
        "status": "accepted",
        "message": "If an account with that email exists, a password reset request has been processed.",
        "email_delivery_configured": smtp_configured,
        "configuration_note": (
            None
            if smtp_configured
            else "SMTP email delivery is not configured. Configure SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, and SMTP_FROM_EMAIL in .env to send reset emails."
        ),
    }


@auth_router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest):
    token_record = get_password_reset_token(hash_token(payload.token))
    if not token_record or token_record.get("used"):
        raise HTTPException(status_code=400, detail="Invalid or already used reset token.")

    try:
        expires_at = datetime.fromisoformat(token_record["expires_at"])
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) >= expires_at:
            raise HTTPException(status_code=400, detail="Password reset token has expired.")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid reset token.")

    now_iso = datetime.now(timezone.utc).isoformat()
    update_user_password(token_record["user_id"], hash_password(payload.new_password), now_iso)
    mark_password_reset_token_used(token_record["id"])
    revoke_user_sessions(token_record["user_id"])
    return {"status": "success", "message": "Password has been reset. Please sign in with your new password."}
