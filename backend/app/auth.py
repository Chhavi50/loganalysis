"""Authentication, Argon2 password hashing, and HttpOnly session management."""
from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import HTTPException, Request, Response

from app.config import settings
from app.database import (
    create_session,
    get_session_by_token_hash,
    get_user_by_id,
    revoke_session,
)

_ph = PasswordHasher()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _ph.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2 hash."""
    try:
        return _ph.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def generate_token() -> str:
    """Generate a cryptographically random URL-safe token."""
    return secrets.token_urlsafe(32)


def hash_token(raw_token: str) -> str:
    """Return SHA-256 hex digest of a raw session or reset token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def sanitize_user(user: Dict[str, Any]) -> Dict[str, Any]:
    """Strip sensitive fields before returning user data to clients."""
    return {
        "id": user["id"],
        "full_name": user["full_name"],
        "email": user["email"],
        "role": user.get("role", "user"),
        "created_at": user["created_at"],
        "updated_at": user["updated_at"],
    }


def issue_session_cookie(response: Response, user_id: str, remember_me: bool = False) -> str:
    """Create a DB-backed session and attach it as an HttpOnly cookie."""
    raw_token = generate_token()
    token_digest = hash_token(raw_token)
    ttl = settings.session_remember_ttl_seconds if remember_me else settings.session_ttl_seconds
    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(seconds=ttl)).isoformat()

    create_session(
        session_id=f"sess_{uuid.uuid4().hex[:12]}",
        token_hash=token_digest,
        user_id=user_id,
        remember_me=remember_me,
        created_at=now.isoformat(),
        expires_at=expires_at,
    )

    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
        max_age=ttl,
        path="/",
    )
    return raw_token


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )


def get_optional_user(request: Request) -> Optional[Dict[str, Any]]:
    """Return the authenticated user dict if a valid session cookie is present, else None."""
    raw_token = request.cookies.get(settings.session_cookie_name)
    if not raw_token:
        return None

    token_digest = hash_token(raw_token)
    session = get_session_by_token_hash(token_digest)
    if not session or session.get("revoked"):
        return None

    try:
        expires_at = datetime.fromisoformat(session["expires_at"])
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) >= expires_at:
            revoke_session(token_digest)
            return None
    except ValueError:
        return None

    user = get_user_by_id(session["user_id"])
    if not user:
        return None
    return sanitize_user(user)


def get_current_user(request: Request) -> Dict[str, Any]:
    """FastAPI dependency enforcing authenticated session cookie."""
    user = get_optional_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in.")
    return user
