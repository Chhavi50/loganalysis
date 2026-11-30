"""Tests for Phase 3 Intelligent Multi-Agent Improvements."""
import pytest
from app.agents.anomaly_detection import AnomalyDetectionAgent
from app.agents.log_ingestion import LogIngestionAgent
from app.orchestrator.workflow import orchestrator
from app.services.llm_service import LLMService


@pytest.mark.asyncio
async def test_temporal_clustering_splits_distant_outages():
    raw_log = """2026-10-19T10:00:01Z [ERROR] [order-service] OperationalError: timeout 1200ms
2026-10-19T10:00:05Z [ERROR] [order-service] OperationalError: timeout 1500ms
2026-10-19T12:30:00Z [ERROR] [order-service] OperationalError: timeout 2000ms"""

    ingestion = LogIngestionAgent()
    anomaly = AnomalyDetectionAgent()

    state = {"raw_log_content": raw_log, "file_name": "temporal.log"}
    state = await ingestion.execute(state)
    state = await anomaly.execute(state)

    # 10:00 burst vs 12:30 event are >300s apart -> 2 separate incidents
    assert len(state["incidents"]) == 2
    assert len(state["handoffs"]) == 1
    assert state["handoffs"][0]["to_agent"] == "Code Context Agent"


@pytest.mark.asyncio
async def test_ranked_hypotheses_separate_verified_evidence_and_assumptions():
    raw_log = """2026-10-19T15:10:08Z [WARN] [payment-gateway] Connection pool saturation high
2026-10-19T15:10:12Z [ERROR] [payment-gateway] PoolExhaustedError: Timeout waiting for connection
2026-10-19T15:10:14Z [ERROR] [payment-gateway] HTTP 503 ServiceUnavailable"""

    ingest_state = await orchestrator.ingest_and_detect(raw_log, "pool_rank.log")
    incident = ingest_state["incidents"][0]
    inv = await orchestrator.run_investigation_pipeline(incident)

    assert len(inv.hypotheses) >= 2
    assert inv.hypotheses[0].rank == 1
    assert inv.hypotheses[1].rank == 2
    assert inv.hypotheses[0].confidence_score >= inv.hypotheses[1].confidence_score
    assert len(inv.hypotheses[0].verified_evidence) > 0
    assert len(inv.hypotheses[0].assumptions) > 0
    assert inv.hypotheses[0].is_confirmed is False
    assert "base_signature_score" in inv.hypotheses[0].confidence_factors


def test_unified_llm_prompt_includes_schema():
    svc = LLMService()
    prompt = svc._build_analysis_prompt(
        incident_title="Auth Failure",
        service="auth-service",
        severity="HIGH",
        evidence_logs=["[ERROR] SignatureVerificationError"],
        code_context=None,
    )
    assert '"verified_evidence"' in prompt
    assert '"assumptions"' in prompt
    assert '"confidence_factors"' in prompt
