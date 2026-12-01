"""Tests for Phase 4 Cybersecurity Module (Security Center)."""
from fastapi.testclient import TestClient
from conftest import auth_client
from app.main import app
from app.services.security_detector import sanitize_log_evidence


def test_sensitive_evidence_sanitization():
    raw = "POST /login Bearer eyJhbGciOi.payload.sig password=MySecret123 api_key=abc999"
    cleaned = sanitize_log_evidence(raw)
    assert "MySecret123" not in cleaned
    assert "abc999" not in cleaned
    assert "eyJhbGciOi" not in cleaned
    assert "***REDACTED***" in cleaned


def test_security_center_detects_all_categories_deduplicates_and_isolates():
    assert TestClient(app).get("/api/security/alerts").status_code == 401

    client_a = auth_client("soc_a@example.com")
    client_b = auth_client("soc_b@example.com")

    threat_log = "\n".join([
        "2026-12-01T10:00:01Z [WARN] [auth-service] Failed login from 192.168.1.50 password=Secret1",
        "2026-12-01T10:00:02Z [WARN] [auth-service] Failed login from 192.168.1.50 password=Secret2",
        "2026-12-01T10:00:03Z [WARN] [auth-service] Failed login from 192.168.1.50",
        "2026-12-01T10:00:04Z [WARN] [auth-service] Failed login from 192.168.1.50",
        "2026-12-01T10:00:05Z [ERROR] [auth-service] Failed login from 192.168.1.50 HTTP 401",
        "2026-12-01T10:01:00Z [ERROR] [api-gateway] Query GET /users?id=1 UNION SELECT * FROM users from 10.0.0.9",
        "2026-12-01T10:02:00Z [ERROR] [web-app] Payload <script>alert(1)</script> blocked from 10.0.0.9",
        "2026-12-01T10:03:00Z [ERROR] [admin-api] HTTP 403 Forbidden for /admin from 10.0.0.9",
        "2026-12-01T10:03:05Z [ERROR] [admin-api] HTTP 403 Forbidden for /admin from 10.0.0.9",
        "2026-12-01T10:03:10Z [ERROR] [admin-api] HTTP 403 Forbidden for /admin from 10.0.0.9",
        "2026-12-01T10:04:00Z [CRITICAL] [iam-service] Unexpected admin access granted role=admin for user bob",
    ])

    upload = client_a.post(
        "/api/logs/upload",
        files={"file": ("threats.log", threat_log.encode("utf-8"), "text/plain")},
    )
    assert upload.status_code == 200

    # Verify all 6 categories detected and sensitive passwords redacted
    alerts = client_a.get("/api/security/alerts").json()["alerts"]
    categories = {a["category"] for a in alerts}
    assert "Brute Force" in categories
    assert "SQL Injection" in categories
    assert "Cross-Site Scripting (XSS)" in categories
    assert "Unauthorized Access" in categories
    assert "Suspicious IP Activity" in categories
    assert "Privilege Escalation" in categories
    assert all("Secret1" not in a["sanitized_evidence"] for a in alerts)
    assert all("does not prove a successful compromise" in a["explanation"] for a in alerts)

    # Deduplication: uploading the exact same log again should not duplicate alerts
    before_count = len(alerts)
    client_a.post(
        "/api/logs/upload",
        files={"file": ("threats.log", threat_log.encode("utf-8"), "text/plain")},
    )
    after_count = len(client_a.get("/api/security/alerts").json()["alerts"])
    assert after_count == before_count

    # Summary endpoint
    summary = client_a.get("/api/security/summary").json()
    assert summary["total_alerts"] == before_count
    assert summary["suspicious_ip_count"] >= 2

    # Status update
    alert_id = alerts[0]["id"]
    upd = client_a.patch(f"/api/security/alerts/{alert_id}/status", json={"status": "Investigating"})
    assert upd.status_code == 200
    assert upd.json()["status"] == "Investigating"
    assert client_a.patch(f"/api/security/alerts/{alert_id}/status", json={"status": "Blocked"}).status_code == 400

    # User B isolation
    assert client_b.get("/api/security/alerts").json()["count"] == 0
    assert client_b.patch(f"/api/security/alerts/{alert_id}/status", json={"status": "Resolved"}).status_code == 404

    # Security report downloads
    md_rep = client_a.get("/api/security/report/download?format=markdown")
    assert md_rep.status_code == 200
    assert "# Security Center Threat Report" in md_rep.text
    json_rep = client_a.get("/api/security/report/download?format=json")
    assert json_rep.status_code == 200
    assert json_rep.json()["total_alerts"] == before_count
