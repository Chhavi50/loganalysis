"""Phase 6 Comprehensive Unit, Integration, Stress, and AI-Failure Tests."""
import time
from unittest.mock import AsyncMock, patch
import pytest

from app.agents.log_ingestion import LogIngestionAgent
from app.agents.anomaly_detection import AnomalyDetectionAgent
from app.agents.code_context import CodeContextAgent
from app.agents.root_cause import RootCauseAnalysisAgent
from app.agents.solution_generation import SolutionGenerationAgent
from app.agents.reporting import ReportingAgent
from app.models.schemas import (
    DetectionMethod, Incident, IncidentStatus, LogEntry, LogLevel, SeverityLevel
)
from app.orchestrator.workflow import orchestrator
from app.services.llm_service import LLMService


def _sample_incident() -> Incident:
    log = LogEntry(
        id="log_unit_1",
        timestamp="2026-10-19T15:10:12Z",
        severity=LogLevel.ERROR,
        service="auth-service",
        message="SignatureVerificationError: kid missing",
        raw_log="2026-10-19T15:10:12Z [ERROR] [auth-service] SignatureVerificationError: kid missing",
        line_number=1,
        metadata={"exception_type": "SignatureVerificationError", "http_status": 500},
    )
    return Incident(
        id="inc_unit_1",
        title="Authentication Cascade Failure in auth-service",
        service="auth-service",
        severity=SeverityLevel.CRITICAL,
        status=IncidentStatus.DETECTED,
        created_at="2026-10-19T15:10:12Z",
        first_seen="2026-10-19T15:10:12Z",
        last_seen="2026-10-19T15:10:12Z",
        error_count=1,
        detection_method=DetectionMethod.RULE_BASED,
        detection_reason="SignatureVerificationError detected",
        evidence_log_ids=[log.id],
        evidence_logs=[log],
    )


@pytest.mark.asyncio
async def test_each_agent_independently():
    # 1. LogIngestionAgent
    ing = LogIngestionAgent()
    s1 = await ing.execute({
        "raw_log_content": "2026-10-19T15:10:12Z [ERROR] [auth-service] SignatureVerificationError: kid missing",
        "file_name": "unit.log",
    })
    assert s1["parsed_logs_count"] == 1

    # 2. AnomalyDetectionAgent
    anom = AnomalyDetectionAgent()
    s2 = await anom.execute({"log_entries": s1["log_entries"], "batch_id": s1["batch_id"]})
    assert len(s2["incidents"]) == 1

    # 3. CodeContextAgent
    cc = CodeContextAgent()
    inc = _sample_incident()
    s3 = await cc.execute({"incident": inc})
    assert "code_context" in s3
    assert s3["code_context"].available is True

    # 4. RootCauseAnalysisAgent
    rca = RootCauseAnalysisAgent()
    s4 = await rca.execute({"incident": inc, "code_context_text": s3.get("code_context_text")})
    assert len(s4["hypotheses"]) >= 1

    # 5. SolutionGenerationAgent
    sol = SolutionGenerationAgent()
    s5 = await sol.execute({"raw_analysis_result": s4["raw_analysis_result"]})
    assert len(s5["proposed_fixes"]) >= 1
    assert all(f.requires_human_approval is True for f in s5["proposed_fixes"])

    # 6. ReportingAgent
    rep = ReportingAgent()
    s6 = await rep.execute({
        "incident": inc,
        "hypotheses": s4["hypotheses"],
        "code_context": s3["code_context"],
        "proposed_fixes": s5["proposed_fixes"],
        "next_debugging_steps": s5["next_debugging_steps"],
        "traces": [],
        "analysis_mode": s4["analysis_mode"],
    })
    assert s6["report"].incident_id == inc.id


@pytest.mark.asyncio
async def test_large_log_file_performance_and_malformed_resilience():
    lines = []
    for i in range(5000):
        if i % 1000 == 0:
            lines.append(f"2026-10-19T15:10:{i % 60:02d}Z [ERROR] [order-service] OperationalError: timeout {i}")
        elif i % 500 == 0:
            lines.append("@@@ MALFORMED GARBAGE LINE ### %%% \t\n")
        else:
            lines.append(f"2026-10-19T15:10:{i % 60:02d}Z [INFO] [order-service] Request {i} ok")

    raw_log = "\n".join(lines)
    start = time.perf_counter()
    state = await orchestrator.ingest_and_detect(raw_log, "large_stress.log")
    elapsed = time.perf_counter() - start

    assert state["parsed_logs_count"] >= 4500
    assert len(state["incidents"]) >= 1
    assert elapsed < 10.0  # Should process 5,000 lines well under 10s


@pytest.mark.asyncio
async def test_ai_provider_failures_gemini_and_openai_fallback():
    svc = LLMService()

    # OpenAI failure -> fallback
    svc.provider = "openai"
    svc.openai_key = "fake-openai-key"
    with patch.object(svc, "_call_openai", new=AsyncMock(side_effect=ValueError("Invalid JSON from OpenAI"))):
        res_openai = await svc.analyze_incident(
            incident_title="OOM Crash",
            service="report-worker",
            severity="CRITICAL",
            evidence_logs=["MemoryError during export", "SIGKILL received"],
        )
    assert res_openai["analysis_mode"] == "fallback_deterministic"
    assert len(res_openai["hypotheses"]) >= 1

    # Gemini failure -> fallback
    svc.provider = "gemini"
    svc.gemini_key = "fake-gemini-key"
    with patch.object(svc, "_call_gemini", new=AsyncMock(side_effect=TimeoutError("Gemini timeout"))):
        res_gemini = await svc.analyze_incident(
            incident_title="DB Timeout",
            service="order-service",
            severity="HIGH",
            evidence_logs=["OperationalError: connection timed out"],
        )
    assert res_gemini["analysis_mode"] == "fallback_deterministic"
    assert len(res_gemini["hypotheses"]) >= 1
