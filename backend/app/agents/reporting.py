"""Reporting Agent."""
from typing import Dict, Any, List
import uuid
from datetime import datetime, timezone
from app.agents.base import BaseAgent
from app.models.schemas import IncidentReport, Incident, CodeContextResult

class ReportingAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Reporting Agent",
            description="Compiles findings from all upstream agents into a comprehensive, exportable incident report."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        incident_data = state.get("incident")
        if not incident_data:
            raise ValueError("No incident provided to Reporting Agent.")

        incident = Incident(**incident_data) if isinstance(incident_data, dict) else incident_data
        hypotheses = state.get("hypotheses", [])
        code_context = state.get("code_context") or CodeContextResult(
            available=False,
            notes="No code context agent run or codebase unavailable."
        )
        proposed_fixes = state.get("proposed_fixes", [])
        next_debugging_steps = state.get("next_debugging_steps", [])
        traces = state.get("traces", [])
        analysis_mode = state.get("analysis_mode", "fallback_deterministic")

        # Generate Executive Summary
        exec_summary = (
            f"Incident '{incident.title}' was detected in service '{incident.service}' with {incident.severity} severity. "
            f"A total of {incident.error_count} associated error logs were isolated. "
            f"The primary root cause hypothesis suggests '{hypotheses[0].title if hypotheses else 'Unknown issue'}' "
            f"with heuristic confidence of {int((hypotheses[0].confidence_score if hypotheses else 0.5) * 100)}%. "
            f"{len(proposed_fixes)} non-destructive remediation procedures have been formulated for operator review."
        )

        # Build chronological timeline
        timeline: List[Dict[str, Any]] = [
            {
                "timestamp": incident.first_seen,
                "event": "First anomalous error detected",
                "service": incident.service,
                "severity": str(incident.severity)
            }
        ]
        for log in incident.evidence_logs:
            timeline.append({
                "timestamp": log.timestamp,
                "event": log.message[:120] + ("..." if len(log.message) > 120 else ""),
                "service": log.service,
                "severity": str(log.severity)
            })
        timeline.append({
            "timestamp": incident.last_seen,
            "event": "Most recent incident error logged",
            "service": incident.service,
            "severity": str(incident.severity)
        })

        uncertainty_notes = (
            "NOTICE: Root-cause hypotheses and confidence metrics are generated through signature-based heuristics "
            "and/or generative AI. They are probabilistic estimations, NOT guaranteed ground-truth diagnoses. "
            "Site Reliability Engineers must inspect active system metrics and test suggested remediations in staging "
            "prior to production deployment."
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        report_id = f"rep_{uuid.uuid4().hex[:10]}"

        report = IncidentReport(
            incident_id=incident.id,
            report_id=report_id,
            generated_at=now_iso,
            title=incident.title,
            severity=incident.severity,
            service=incident.service,
            executive_summary=exec_summary,
            anomaly_detection_details={
                "detection_method": str(incident.detection_method),
                "detection_reason": incident.detection_reason,
                "ml_anomaly_score": incident.ml_anomaly_score,
                "ml_model_used": incident.ml_model_used,
                "error_count": incident.error_count
            },
            timeline_events=timeline,
            evidence_logs=incident.evidence_logs,
            hypotheses=hypotheses,
            code_context=code_context,
            proposed_fixes=proposed_fixes,
            uncertainty_notes=uncertainty_notes,
            next_debugging_steps=next_debugging_steps,
            agent_traces=traces,
            analysis_mode=analysis_mode
        )

        state["report"] = report
        return state

def generate_markdown_report(report: IncidentReport) -> str:
    """Format IncidentReport as standard clean Markdown document."""
    md = []
    md.append(f"# Incident Report: {report.title}")
    md.append(f"**Report ID**: `{report.report_id}` | **Incident ID**: `{report.incident_id}`")
    md.append(f"**Severity**: `{report.severity}` | **Service**: `{report.service}`")
    md.append(f"**Generated At**: {report.generated_at} | **Analysis Engine**: `{report.analysis_mode}`\n")
    
    md.append("## Executive Summary")
    md.append(f"{report.executive_summary}\n")

    md.append("## Anomaly Detection Details")
    md.append(f"- **Method**: {report.anomaly_detection_details.get('detection_method')}")
    md.append(f"- **Reason**: {report.anomaly_detection_details.get('detection_reason')}")
    md.append(f"- **Model Used**: {report.anomaly_detection_details.get('ml_model_used')}")
    md.append(f"- **Error Count**: {report.anomaly_detection_details.get('error_count')}\n")

    md.append("## Root Cause Hypotheses")
    for hyp in report.hypotheses:
        md.append(f"### #{hyp.rank} - {hyp.title} (Confidence: {int(hyp.confidence_score * 100)}%)")
        md.append(f"{hyp.description}\n")
        md.append(f"**Confidence Basis**: {hyp.confidence_basis}")
        md.append(f"**Status**: {'Confirmed' if hyp.is_confirmed else 'Suspected (Requires Verification)'}")
        if hyp.verified_evidence:
            md.append("**Verified Log/Code Evidence:**")
            for ev in hyp.verified_evidence:
                md.append(f"- {ev}")
        elif hyp.supporting_evidence:
            md.append("**Supporting Evidence:**")
            for ev in hyp.supporting_evidence:
                md.append(f"- {ev}")
        if hyp.assumptions:
            md.append("**AI / Heuristic Assumptions (Unverified):**")
            for asm in hyp.assumptions:
                md.append(f"- {asm}")
        if hyp.missing_information:
            md.append("**Missing Information Needed for Confirmation:**")
            for mi in hyp.missing_information:
                md.append(f"- {mi}")
        md.append("")

    if report.code_context and report.code_context.available and report.code_context.items:
        md.append("## Code Context & Evidence")
        for item in report.code_context.items:
            md.append(f"### File: `{item.file_path}` (Lines {item.line_start}-{item.line_end})")
            md.append(f"**Relevance**: {item.relevance_reason}")
            md.append(f"```python\n{item.code_snippet}\n```\n")
    else:
        md.append("## Code Context")
        md.append(f"_{report.code_context.notes if report.code_context else 'No code context available.'}_\n")

    md.append("## Proposed Remediation & Fixes")
    for fix in report.proposed_fixes:
        md.append(f"### [{fix.category}] {fix.title}")
        md.append(f"{fix.description}\n")
        md.append(f"**Rationale**: {fix.rationale}")
        if fix.action_items:
            md.append("**Action Items:**")
            for action in fix.action_items:
                md.append(f"1. {action}")
        if fix.config_snippet:
            md.append(f"**Config Update:**\n```ini\n{fix.config_snippet}\n```")
        if fix.code_diff:
            md.append(f"**Code Diff:**\n```diff\n{fix.code_diff}\n```")
        if fix.verification_steps:
            md.append("**Verification Steps:**")
            for step in fix.verification_steps:
                md.append(f"- [ ] {step}")
        md.append("")

    md.append("## Timeline of Events")
    for t in report.timeline_events:
        md.append(f"- `{t.get('timestamp')}` **[{t.get('service')}]**: {t.get('event')}")
    md.append("")

    md.append("## Next Recommended Debugging Steps")
    for step in report.next_debugging_steps:
        md.append(f"1. {step}")
    md.append("")

    md.append("## Reliability & Uncertainty Notes")
    md.append(f"> {report.uncertainty_notes}\n")

    md.append("---")
    md.append("Generated by AI DevOps Agent Multi-Agent Orchestrator.")
    return "\n".join(md)
