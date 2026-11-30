"""Tests for Phase A Report Generation, Persistence, Export, Failure Handling, and Retry."""
from unittest.mock import AsyncMock, patch
from conftest import auth_client
from app.orchestrator.workflow import orchestrator


def test_report_generation_persistence_list_and_exports():
    client = auth_client("rep1@example.com")

    ingest = client.post("/api/logs/sample/pool_exhaustion")
    assert ingest.status_code == 200
    inc_id = ingest.json()["incidents"][0]["id"]

    inv = client.post(f"/api/incidents/{inc_id}/investigate")
    assert inv.status_code == 200
    body = inv.json()
    assert body["report_status"] == "GENERATED"
    assert body["report_error"] is None
    assert body["report"]["incident_id"] == inc_id

    # Verify persistence via GET /api/reports & GET /api/incidents/{id}/report
    list_resp = client.get("/api/reports")
    assert list_resp.status_code == 200
    assert any(r["incident_id"] == inc_id for r in list_resp.json())

    single_resp = client.get(f"/api/incidents/{inc_id}/report")
    assert single_resp.status_code == 200
    assert single_resp.json()["report_id"] == body["report"]["report_id"]

    # Verify Markdown & JSON export endpoints
    md_resp = client.get(f"/api/incidents/{inc_id}/report/download?format=markdown")
    assert md_resp.status_code == 200
    assert "# Incident Report:" in md_resp.text

    json_resp = client.get(f"/api/incidents/{inc_id}/report/download?format=json")
    assert json_resp.status_code == 200
    assert json_resp.json()["incident_id"] == inc_id


def test_report_failure_records_error_and_retry_succeeds():
    client = auth_client("rep2@example.com")

    ingest = client.post("/api/logs/sample/database_timeout")
    assert ingest.status_code == 200
    inc_id = ingest.json()["incidents"][0]["id"]

    # Simulate ReportingAgent failure on first run
    with patch.object(
        orchestrator.reporting_agent,
        "process",
        new=AsyncMock(side_effect=RuntimeError("Simulated report synthesis error")),
    ):
        failed_inv = client.post(f"/api/incidents/{inc_id}/investigate")
        assert failed_inv.status_code == 200
        failed_body = failed_inv.json()
        assert failed_body["report_status"] == "FAILED"
        assert "Simulated report synthesis error" in failed_body["report_error"]
        assert failed_body["report"] is None
        assert failed_body["status"] == "PARTIAL_SUCCESS"

    # Retry endpoint should now succeed and persist the report
    retry_resp = client.post(f"/api/incidents/{inc_id}/report/retry")
    assert retry_resp.status_code == 200
    retry_body = retry_resp.json()
    assert retry_body["report_status"] == "GENERATED"
    assert retry_body["report"] is not None
    assert retry_body["report"]["incident_id"] == inc_id
