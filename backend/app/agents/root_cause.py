"""Root Cause Analysis (RCA) Agent."""
from typing import Dict, Any, List
import uuid
from app.agents.base import BaseAgent
from app.models.schemas import Hypothesis, Incident
from app.services.llm_service import llm_service

class RootCauseAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Root Cause Analysis Agent",
            description="Evaluates incident evidence, generates structured root-cause hypotheses, and estimates heuristic confidence."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        incident_data = state.get("incident")
        if not incident_data:
            raise ValueError("No incident provided to Root Cause Analysis Agent.")

        # Ensure incident object
        if isinstance(incident_data, dict):
            incident = Incident(**incident_data)
        else:
            incident = incident_data

        evidence_log_lines = [
            f"[{e.severity}] [{e.timestamp}] {e.raw_log}" 
            for e in incident.evidence_logs
        ]

        # Call LLM / Fallback service
        code_context_str = state.get("code_context_text")
        analysis_result = await llm_service.analyze_incident(
            incident_title=incident.title,
            service=incident.service,
            severity=str(incident.severity),
            evidence_logs=evidence_log_lines,
            code_context=code_context_str
        )

        raw_hypotheses = analysis_result.get("hypotheses", [])
        structured_hypotheses: List[Hypothesis] = []

        for idx, h in enumerate(raw_hypotheses, start=1):
            structured_hypotheses.append(Hypothesis(
                id=f"hyp_{uuid.uuid4().hex[:8]}",
                rank=h.get("rank", idx),
                title=h.get("title", f"Hypothesis {idx}"),
                description=h.get("description", ""),
                supporting_evidence=h.get("supporting_evidence", []),
                missing_information=h.get("missing_information", []),
                confidence_score=float(h.get("confidence_score", 0.75)),
                confidence_basis=h.get("confidence_basis", "Heuristic error signature matching"),
                is_confirmed=False  # Strict requirement: Never claim confirmed without telemetry
            ))

        state["hypotheses"] = structured_hypotheses
        state["analysis_mode"] = analysis_result.get("analysis_mode", "fallback_deterministic")
        state["raw_analysis_result"] = analysis_result

        return state
