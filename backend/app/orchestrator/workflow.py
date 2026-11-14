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
    update_incident_status, save_incident_report
)

class DevOpsOrchestrator:
    def __init__(self):
        self.log_ingestion_agent = LogIngestionAgent()
        self.anomaly_detection_agent = AnomalyDetectionAgent()
        self.code_context_agent = CodeContextAgent()
        self.root_cause_agent = RootCauseAnalysisAgent()
        self.solution_generation_agent = SolutionGenerationAgent()
        self.reporting_agent = ReportingAgent()

    async def ingest_and_detect(self, raw_log_content: str, file_name: str) -> Dict[str, Any]:
        """
        Stage 1 Workflow: Log Ingestion -> Anomaly Detection.
        Parses logs, discovers incidents, and persists them into SQLite.
        """
        state: Dict[str, Any] = {
            "raw_log_content": raw_log_content,
            "file_name": file_name,
            "traces": [],
            "errors": []
        }

        # 1. Log Ingestion Agent
        state = await self.log_ingestion_agent.execute(state)
        if "log_entries" not in state or not state["log_entries"]:
            return state

        # Save batch and logs in SQLite
        batch_id = state["batch_id"]
        save_batch(batch_id, file_name, state["total_lines"], datetime.now(timezone.utc).isoformat())
        save_parsed_logs([entry.model_dump() for entry in state["log_entries"]], batch_id=batch_id)

        # 2. Anomaly Detection Agent
        state = await self.anomaly_detection_agent.execute(state)

        # Save detected incidents in SQLite
        for inc in state.get("incidents", []):
            save_incident(inc.model_dump())

        return state

    async def run_investigation_pipeline(self, incident: Incident) -> WorkflowExecutionResponse:
        """
        Stage 2 Workflow: Code Context -> Root Cause Analysis -> Solution Generation -> Reporting.
        Coordinates investigation of an incident, updates status, and saves report.
        """
        state: Dict[str, Any] = {
            "incident": incident,
            "traces": [],
            "errors": []
        }

        update_incident_status(incident.id, "INVESTIGATING")

        # 1. Code Context Agent (retrieves relevant code excerpts without fabricating)
        state = await self.code_context_agent.execute(state)

        # 2. Root Cause Analysis Agent (generates hypotheses and heuristic confidence)
        state = await self.root_cause_agent.execute(state)

        # 3. Solution Generation Agent (proposes fixes, configs, diffs)
        state = await self.solution_generation_agent.execute(state)

        # 4. Reporting Agent (synthesizes structured report and timeline)
        state = await self.reporting_agent.execute(state)

        # Save completed report in SQLite
        report = state.get("report")
        if report:
            save_incident_report(report.model_dump())
            update_incident_status(incident.id, "ANALYZED")

        return WorkflowExecutionResponse(
            incident_id=incident.id,
            status="SUCCESS" if not state.get("errors") else "PARTIAL_SUCCESS",
            agent_traces=state.get("traces", []),
            hypotheses=state.get("hypotheses", []),
            code_context=state.get("code_context"),
            proposed_fixes=state.get("proposed_fixes", []),
            report=report,
            errors=state.get("errors", [])
        )

orchestrator = DevOpsOrchestrator()
