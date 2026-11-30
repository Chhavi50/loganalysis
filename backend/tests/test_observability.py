"""Tests for Phase 2 Observability: Prometheus metrics, OpenTelemetry traces, and retry/failure tracking."""
from unittest.mock import AsyncMock, patch
import pytest
from conftest import auth_client
from app.services.llm_service import LLMService


def test_prometheus_metrics_and_observability_endpoints():
    client = auth_client()

    # Trigger an API request and sample ingestion
    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    assert "X-Trace-Id" in health_resp.headers
    assert "X-Response-Time-Ms" in health_resp.headers

    sample_resp = client.post("/api/logs/sample/pool_exhaustion")
    assert sample_resp.status_code == 200

    # Check Prometheus /metrics endpoint
    metrics_resp = client.get("/metrics")
    assert metrics_resp.status_code == 200
    body = metrics_resp.text
    assert "devops_agent_http_requests_total" in body
    assert "devops_agent_http_request_duration_seconds" in body
    assert "devops_agent_executions_total" in body

    # Check JSON /api/observability endpoint
    obs_resp = client.get("/api/observability")
    assert obs_resp.status_code == 200
    obs = obs_resp.json()
    assert obs["api_metrics"]["total_requests"] >= 2
    assert len(obs["agent_metrics"]) >= 2
    assert len(obs["recent_traces"]) >= 1
    assert obs["prometheus_endpoint"] == "/metrics"


@pytest.mark.asyncio
async def test_llm_retry_and_fallback_counters():
    from app.observability import telemetry

    before = telemetry.get_snapshot()["counters"]

    svc = LLMService()
    svc.provider = "gemini"
    svc.gemini_key = "fake-test-key"

    with patch.object(svc, "_call_gemini", new=AsyncMock(side_effect=RuntimeError("simulated timeout"))):
        result = await svc.analyze_incident(
            incident_title="Database Pool Exhaustion",
            service="payment-gateway",
            severity="CRITICAL",
            evidence_logs=["PoolExhaustedError: Timeout waiting for free connection"],
        )

    assert result["analysis_mode"] == "fallback_deterministic"
    after = telemetry.get_snapshot()["counters"]
    assert after["total_retries"] >= before["total_retries"] + 1
    assert after["llm_failures"] >= before["llm_failures"] + 2
    assert after["llm_fallbacks"] >= before["llm_fallbacks"] + 1
