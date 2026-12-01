"""Tests for RCA, Code Context, Solution Generation, Reporting, and Orchestrator."""
import pytest
from app.orchestrator.workflow import orchestrator
from app.agents.reporting import generate_markdown_report

@pytest.mark.asyncio
async def test_end_to_end_orchestrator_workflow():
    raw_log = """2026-10-19T15:10:08.504Z [WARN] [payment-gateway] Connection pool saturation high: 20 of 20 connections occupied.
2026-10-19T15:10:12.781Z [ERROR] [payment-gateway] PoolExhaustedError: Timeout waiting for free connection from pool after 5000ms.
2026-10-19T15:10:14.050Z [ERROR] [payment-gateway] HTTP 503 Se
rviceUnavailable - Payment charge processing aborted
2026-10-19T15:10:19.412Z [CRITICAL] [payment-gateway] 15 payment transactions failed in 10s window."""

    # Stage 1: Ingestion & Anomaly Detection
    ingest_state = await orchestrator.ingest_and_detect(raw_log, "pool_test.log")
    assert len(ingest_state["incidents"]) >= 1
    
    incident = ingest_state["incidents"][0]
    
    # Stage 2: Multi-Agent Investigation Pipeline
    inv_response = await orchestrator.run_investigation_pipeline(incident)
    
    assert inv_response.status == "SUCCESS"
    assert len(inv_response.agent_traces) == 4  # Code Context, RCA, Solution, Reporting
    assert len(inv_response.hypotheses) >= 1
    
    # Check hypothesis requirements
    hyp = inv_response.hypotheses[0]
    assert hyp.confidence_score > 0.0 and hyp.confidence_score <= 1.0
    assert hyp.is_confirmed is False  # Never confirmed without telemetry
    assert len(hyp.supporting_evidence) > 0
    assert len(hyp.missing_information) > 0

    # Check code context
    assert inv_response.code_context is not None
    assert inv_response.code_context.available is True
    assert len(inv_response.code_context.items) > 0
    assert any("services/database.py" in item.file_path for item in inv_response.code_context.items)

    # Check proposed fixes
    assert len(inv_response.proposed_fixes) >= 1
    fix = inv_response.proposed_fixes[0]
    assert fix.requires_human_approval is True
    assert "Requires Verification" in fix.status_label

    # Check report
    assert inv_response.report is not None
    assert inv_response.report.incident_id == incident.id
    md_content = generate_markdown_report(inv_response.report)
    assert "# Incident Report" in md_content
    assert "Executive Summary" in md_content
