"""Central Orchestrator coordinating Multi-Agent DevOps workflow."""
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from app.agents.log_ingestion import LogIngestionAgent
from app.agents.anomaly_detection import AnomalyDetectionAgent
from app.agents.code_context import CodeContextAgent
from app.agents.root_cause import RootCauseAnalysisAgent
from app.agents.solution_generation import SolutionGenerationAgent
from app.agents.reporting import ReportingAgent
from app.models.schemas import Incident, WorkflowExecutionResponse
from app.database import (
    save_batch, save_parsed_logs, save_incident,
    get_incident_by_id, update_incident_status, save_incident_report,
    save_security_alerts
)
from app.observability import StatusCode, get_tracer, telemetry
from app.services.security_detector import detect_security_alerts

tracer = get_tracer("app.orchestrator")

class DevOpsOrchestrator:
    def __init__(self):
        self.log_ingestion_agent = LogIngestionAgent()
        self.anomaly_detection_agent = AnomalyDetectionAgent()
        self.code_context_agent = CodeContextAgent()
        self.root_cause_agent = RootCauseAnalysisAgent()
        self.solution_generation_agent = SolutionGenerationAgent()
        self.reporting_agent = ReportingAgent()

    async def ingest_and_detect(
        self, raw_log_content: str, file_name: str, user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Stage 1 Workflow: Log Ingestion -> Anomaly Detection.
        Parses logs, discovers incidents, and persists them into SQLite.
        """
        state: Dict[str, Any] = {
            "raw_log_content": raw_log_content,
            "file_name": file_name,
            "user_id": user_id,
            "traces": [],
            "errors": []
        }

        with tracer.start_as_current_span("workflow.ingest_and_detect") as span:
            span.set_attribute("file.name", file_name)

            # 1. Log Ingestion Agent
            state = await self.log_ingestion_agent.execute(state)
            if "log_entries" not in state or not state["log_entries"]:
                span.set_status(StatusCode.OK)
                return state

            # Save batch and logs in SQLite (scoped to user_id if provided)
            batch_id = state["batch_id"]
            save_batch(
                batch_id, file_name, state["total_lines"],
                datetime.now(timezone.utc).isoformat(), user_id=user_id
            )
            save_parsed_logs(
                [entry.model_dump() for entry in state["log_entries"]],
                batch_id=batch_id, user_id=user_id
            )

            # 2. Anomaly Detection Agent
            state = await self.anomaly_detection_agent.execute(state)

            # Save detected incidents in SQLite
            for inc in state.get("incidents", []):
                save_incident(inc.model_dump(), user_id=user_id)

            # Security Center scan (separate from operational incidents; deduplicated & sanitized)
            sec_alerts = detect_security_alerts(
                state["log_entries"], batch_id=batch_id, user_id=user_id
            )
            if sec_alerts:
                save_security_alerts(sec_alerts)
            state["security_alerts_count"] = len(sec_alerts)

            telemetry.record_ingestion(len(state["log_entries"]), state.get("incidents", []))
            span.set_attribute("logs.parsed_count", len(state["log_entries"]))
            span.set_attribute("incidents.detected_count", len(state.get("incidents", [])))
            span.set_status(StatusCode.OK)

        return state

    async def run_investigation_pipeline(
        self, incident: Incident, user_id: Optional[str] = None
    ) -> WorkflowExecutionResponse:
        """
        Stage 2 Workflow: Code Context -> Root Cause Analysis -> Solution Generation -> Reporting.
        Coordinates investigation of an incident, updates status, and saves report.
        """
        state: Dict[str, Any] = {
            "incident": incident,
            "user_id": user_id,
            "traces": [],
            "errors": []
        }

        with tracer.start_as_current_span("workflow.investigation_pipeline") as span:
            span.set_attribute("incident.id", incident.id)
            span.set_attribute("incident.service", incident.service)

            # Ensure incident record exists in SQLite before saving report (FK integrity)
            if not get_incident_by_id(incident.id, user_id=user_id):
                save_incident(incident.model_dump(), user_id=user_id)

            update_incident_status(incident.id, "INVESTIGATING")

            # 1. Code Context Agent (retrieves relevant code excerpts without fabricating)
            state = await self.code_context_agent.execute(state)

            # 2. Root Cause Analysis Agent (generates hypotheses and heuristic confidence)
            state = await self.root_cause_agent.execute(state)

            # 3. Solution Generation Agent (proposes fixes, configs, diffs)
            state = await self.solution_generation_agent.execute(state)

            # 4. Reporting Agent (synthesizes structured report and timeline)
            state = await self.reporting_agent.execute(state)

            # Verify & persist completed report in SQLite
            report = state.get("report")
            report_status = "FAILED"
            report_error: Optional[str] = None

            reporting_traces = [
                t for t in state.get("traces", []) if "Reporting" in t.agent_name
            ]
            if reporting_traces and reporting_traces[-1].status == "FAILED":
                report_error = reporting_traces[-1].message
            elif report is None:
                report_error = "Reporting Agent completed without producing a report object."
            else:
                try:
                    save_incident_report(report.model_dump(), user_id=user_id)
                    update_incident_status(incident.id, "ANALYZED")
                    report_status = "GENERATED"
                except Exception as exc:
                    report_error = f"Failed to persist incident report: {str(exc)}"
                    state.setdefault("errors", []).append(report_error)
                    report = None

            if report_status == "FAILED":
                update_incident_status(incident.id, "DETECTED")

            span.set_status(StatusCode.ERROR if (state.get("errors") or report_status == "FAILED") else StatusCode.OK)

        overall_status = "SUCCESS" if (not state.get("errors") and report_status == "GENERATED") else "PARTIAL_SUCCESS"

        return WorkflowExecutionResponse(
            incident_id=incident.id,
            status=overall_status,
            agent_traces=state.get("traces", []),
            hypotheses=state.get("hypotheses", []),
            code_context=state.get("code_context"),
            proposed_fixes=state.get("proposed_fixes", []),
            report=report,
            report_status=report_status,
            report_error=report_error,
            errors=state.get("errors", [])
        )

    async def retry_report_generation(
        self, incident: Incident, user_id: Optional[str] = None
    ) -> WorkflowExecutionResponse:
        """Re-run investigation/reporting for an incident when report generation failed or needs regeneration."""
        return await self.run_investigation_pipeline(incident, user_id=user_id)

orchestrator = DevOpsOrchestrator()
