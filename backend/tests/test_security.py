"""Tests for Phase 5 Security and Reliability."""
from conftest import auth_client
from app.config import settings
from app.security import rate_limiter, sanitize_filename, sanitize_remediation_items


def test_security_headers_and_filename_sanitization():
    client = auth_client("sec1@example.com")
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"

    assert sanitize_filename("../../etc/passwd.log") == "passwd.log"
    assert sanitize_filename("weird file;name.txt") == "weird_file_name.txt"


def test_upload_rejects_binary_null_bytes_and_oversized_payload(monkeypatch):
    client = auth_client("sec2@example.com")

    # Reject binary null bytes
    resp_bin = client.post(
        "/api/logs/upload",
        files={"file": ("bad.log", b"2026-10-19T10:00:00Z [ERROR] \x00binary", "text/plain")},
    )
    assert resp_bin.status_code == 400
    assert "Binary content" in resp_bin.json()["detail"]

    # Reject oversized payload
    monkeypatch.setattr(settings, "max_upload_size_bytes", 100)
    resp_big = client.post(
        "/api/logs/upload",
        files={"file": ("big.log", b"A" * 200, "text/plain")},
    )
    assert resp_big.status_code == 413


def test_admin_api_key_guard_on_reset(monkeypatch):
    client = auth_client("sec3@example.com")
    monkeypatch.setattr(settings, "admin_api_key", "super-secret-admin-key")

    resp_unauth = client.post("/api/reset")
    assert resp_unauth.status_code == 401

    resp_wrong = client.post("/api/reset", headers={"X-API-Key": "wrong"})
    assert resp_wrong.status_code == 401

    resp_ok = client.post("/api/reset", headers={"X-API-Key": "super-secret-admin-key"})
    assert resp_ok.status_code == 200


def test_rate_limiter_enforces_429(monkeypatch):
    client = auth_client("sec4@example.com")
    rate_limiter.reset()
    monkeypatch.setattr(rate_limiter, "max_requests", 3)

    try:
        for _ in range(3):
            r = client.get("/api/dashboard")
            assert r.status_code == 200
        blocked = client.get("/api/dashboard")
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
    finally:
        rate_limiter.reset()


def test_remediation_safety_flags_dangerous_commands():
    items, flagged = sanitize_remediation_items([
        "Restart worker gracefully",
        "Run rm -rf /var/log/app/*",
        "Execute DROP TABLE sessions;",
    ])
    assert flagged is True
    assert items[0] == "Restart worker gracefully"
    assert "[SAFETY REVIEW REQUIRED" in items[1]
    assert "[SAFETY REVIEW REQUIRED" in items[2]
