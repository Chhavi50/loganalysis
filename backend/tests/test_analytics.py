"""Tests for Phase 4 Analytics API endpoint."""
from conftest import auth_client


def test_analytics_endpoint_returns_service_health_and_trends():
    client = auth_client()

    # Ingest sample log
    resp = client.post("/api/logs/sample/pool_exhaustion")
    assert resp.status_code == 200

    analytics_resp = client.get("/api/analytics")
    assert analytics_resp.status_code == 200
    data = analytics_resp.json()

    assert "service_health" in data
    assert "error_frequency" in data
    assert "severity_distribution" in data
    assert "status_distribution" in data
    assert len(data["service_health"]) >= 1
    assert len(data["error_frequency"]) >= 1
    assert data["severity_distribution"]["CRITICAL"] + data["severity_distribution"]["HIGH"] >= 1
