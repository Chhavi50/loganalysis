"""Tests for Phase B Authentication, Session Expiry, Password Reset, and User Data Isolation."""
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app.main import app
from app.database import get_db_connection


def _register_user(client: TestClient, email: str, password: str = "SecurePass123", name: str = "Test Engineer"):
    return client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "accept_terms": True,
        },
    )


def test_protected_endpoints_require_authentication():
    client = TestClient(app)
    for path in ["/api/auth/me", "/api/dashboard", "/api/logs", "/api/incidents", "/api/reports", "/api/analytics", "/api/observability"]:
        resp = client.get(path)
        assert resp.status_code == 401, f"Expected 401 for {path}, got {resp.status_code}"

    # Public health check stays accessible
    assert client.get("/api/health").status_code == 200


def test_signup_login_logout_and_bad_credentials():
    client = TestClient(app)

    # Weak password rejected
    bad_pw = _register_user(client, "weak@example.com", password="short")
    assert bad_pw.status_code == 422

    # Valid signup sets HttpOnly session cookie
    reg = _register_user(client, "alice@example.com", password="Password123", name="Alice SRE")
    assert reg.status_code == 201
    assert reg.json()["user"]["email"] == "alice@example.com"
    assert "devops_session" in client.cookies

    # Duplicate email rejected
    dup = _register_user(client, "alice@example.com", password="Password123")
    assert dup.status_code == 409

    # Session preserves authenticated /me
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["full_name"] == "Alice SRE"

    # Logout invalidates session
    out = client.post("/api/auth/logout")
    assert out.status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Wrong password rejected
    bad_login = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "WrongPassword1"})
    assert bad_login.status_code == 401

    # Valid login restores session
    good_login = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "Password123", "remember_me": True})
    assert good_login.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_session_expiry_rejects_expired_cookie():
    client = TestClient(app)
    reg = _register_user(client, "expiry@example.com", password="Password123")
    assert reg.status_code == 201
    assert client.get("/api/auth/me").status_code == 200

    # Force session expiration in SQLite
    past_iso = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
    conn = get_db_connection()
    with conn:
        conn.execute("UPDATE sessions SET expires_at = ?", (past_iso,))
    conn.close()

    assert client.get("/api/auth/me").status_code == 401


def test_user_data_isolation_between_accounts():
    client_a = TestClient(app)
    client_b = TestClient(app)

    assert _register_user(client_a, "usera@example.com", name="User A").status_code == 201
    assert _register_user(client_b, "userb@example.com", name="User B").status_code == 201

    # User A ingests sample log and investigates incident
    ingest = client_a.post("/api/logs/sample/pool_exhaustion")
    assert ingest.status_code == 200
    inc_id = ingest.json()["incidents"][0]["id"]
    inv = client_a.post(f"/api/incidents/{inc_id}/investigate")
    assert inv.status_code == 200

    # User B must NOT see User A's incidents, logs, or reports
    assert client_b.get("/api/incidents").json() == []
    assert client_b.get("/api/reports").json() == []
    assert client_b.get("/api/logs").json()["count"] == 0
    assert client_b.get(f"/api/incidents/{inc_id}").status_code == 404
    assert client_b.get(f"/api/incidents/{inc_id}/report").status_code == 404
    assert client_b.get(f"/api/incidents/{inc_id}/report/download").status_code == 404


def test_profile_change_password_and_forgot_password_workflow():
    client = TestClient(app)
    assert _register_user(client, "profile@example.com", password="OldPassword1", name="Original Name").status_code == 201

    # Update profile
    upd = client.put("/api/auth/profile", json={"full_name": "Updated SRE"})
    assert upd.status_code == 200
    assert upd.json()["user"]["full_name"] == "Updated SRE"

    # Change password
    chg = client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPassword1", "new_password": "NewPassword2"},
    )
    assert chg.status_code == 200

    # Forgot password returns generic response regardless of email existence and documents SMTP config
    fp_unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    fp_known = client.post("/api/auth/forgot-password", json={"email": "profile@example.com"})
    assert fp_unknown.status_code == 200
    assert fp_known.status_code == 200
    assert fp_unknown.json()["message"] == fp_known.json()["message"]
    assert fp_known.json()["email_delivery_configured"] is False
    assert "SMTP_HOST" in fp_known.json()["configuration_note"]
