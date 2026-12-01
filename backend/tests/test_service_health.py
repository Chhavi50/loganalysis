"""Tests for Phase 4 Service Health Score Calculation and APIs."""
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from conftest import auth_client
from app.main import app
from app.services.health_score import classify_health_status, compute_service_health_entry


def test_health_score_calculation_deduplication_and_status_thresholds():
    now = datetime.now(timezone.utc)
    recent_iso = now.isoformat()
    old_iso = (now - timedelta(hours=30)).isoformat()

    assert classify_health_status(100) == "HEALTHY"
    assert classify_health_status(85) == "HEALTHY"
    assert classify_health_status(84) == "DEGRADED"
    assert classify_health_status(60) == "DEGRADED"
    assert classify_health_status(59) == "CRITICAL"
    assert classify_health_status(0) == "CRITICAL"

    # Service with no incidents -> 100 HEALTHY
    healthy = compute_service_health_entry("edge-proxy", incidents=[], logs=[], now=now)
    assert healthy["health_score"] == 100
    assert healthy["health_status"] == "HEALTHY"

    # Multiple incidents + duplicate ID + old >24h incident ignored in penalty
    incidents = [
        {"id": "i1", "service": "orders", "severity": "CRITICAL", "created_at": recent_iso, "last_seen": recent_iso},
        {"id": "i1", "service": "orders", "severity": "CRITICAL", "created_at": recent_iso, "last_seen": recent_iso},  # duplicate
        {"id": "i2", "service": "orders", "severity": "HIGH", "created_at": recent_iso, "last_seen": recent_iso},
        {"id": "i3", "service": "orders", "severity": "MEDIUM", "created_at": recent_iso, "last_seen": recent_iso},
        {"id": "i4", "service": "orders", "severity": "LOW", "created_at": recent_iso, "last_seen": recent_iso},
        {"id": "i5", "service": "orders", "severity": "CRITICAL", "created_at": old_iso, "last_seen": old_iso},  # >24h
    ]
    res = compute_service_health_entry("orders", incidents=incidents, logs=[], now=now)
    # 100 - (20 + 10 + 5 + 2) = 63 -> DEGRADED
    assert res["health_score"] == 63
    assert res["health_status"] == "DEGRADED"
    assert res["total_incidents"] == 5
    assert res["critical_incidents"] == 1
    assert "37 points" in res["explanation"]

    # Score never drops below 0
    many_critical = [
        {"id": f"c{i}", "service": "billing", "severity": "CRITICAL", "created_at": recent_iso}
        for i in range(7)
    ]
    clamped = compute_service_health_entry("billing", incidents=many_critical, logs=[], now=now)
    assert clamped["health_score"] == 0
    assert clamped["health_status"] == "CRITICAL"


def test_service_health_api_endpoints_and_auth():
    assert TestClient(app).get("/api/services/health").status_code == 401

    client = auth_client("health_test@example.com")
    ingest = client.post("/api/logs/sample/pool_exhaustion")
    assert ingest.status_code == 200

    all_resp = client.get("/api/services/health")
    assert all_resp.status_code == 200
    services = all_resp.json()["services"]
    assert len(services) >= 1

    svc_name = services[0]["service_name"]
    detail_resp = client.get(f"/api/services/{svc_name}/health")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["service_name"] == svc_name
    assert 0 <= detail["health_score"] <= 100
    assert detail["health_status"] in ("HEALTHY", "DEGRADED", "CRITICAL")
    assert "explanation" in detail
    assert "suggested_actions" in detail

    assert client.get("/api/services/nonexistent-service/health").status_code == 404
