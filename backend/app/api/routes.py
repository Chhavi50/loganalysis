"""FastAPI router endpoints for AI DevOps Agent (Auth-Protected & User-Isolated)."""
import os
import json
from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Query, Response

from app.auth import get_current_user
from app.config import settings
from app.security import read_upload_with_limit, sanitize_filename, verify_admin_access
from app.models.schemas import (
    Incident, IncidentReport,
    LogUploadResponse, DashboardSummary, WorkflowExecutionResponse
)
from app.database import (
    get_all_logs, get_all_incidents, get_incident_by_id,
    get_incident_report, get_all_incident_reports, get_dashboard_metrics, get_analytics_summary,
    clear_all_data, get_logs_by_ids
)
from app.orchestrator.workflow import orchestrator
from app.agents.reporting import generate_markdown_report
from app.observability import telemetry

router = APIRouter(prefix="/api")


@router.get("/health")
async def health_check():
    """Public health check endpoint."""
    return {
        "status": "healthy",
        "app_name": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "llm_provider": settings.llm_provider,
        "max_upload_size_mb": settings.max_upload_size_bytes // (1024 * 1024)
    }


@router.get("/dashboard", response_model=DashboardSummary)
async def get_dashboard(current_user: dict = Depends(get_current_user)):
    """Returns aggregated real metrics computed from the authenticated user's logs and incidents."""
    metrics = get_dashboard_metrics(user_id=current_user["id"])
    return DashboardSummary(**metrics)


@router.get("/logs")
async def list_logs(
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    severity: Optional[str] = Query(None),
    service: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    """Retrieve ingested logs for the authenticated user with filtering and pagination."""
    logs = get_all_logs(
        limit=limit,
        offset=offset,
        severity=severity,
        service=service,
        search=search,
        user_id=current_user["id"],
    )
    return {"logs": logs, "count": len(logs), "offset": offset, "limit": limit}


@router.post("/logs/upload", response_model=LogUploadResponse)
async def upload_log_file(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload a raw .log or .txt file and run Ingestion + Anomaly Detection."""
    filename = sanitize_filename(file.filename)
    if not any(filename.lower().endswith(ext) for ext in settings.allowed_extensions):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file extension. Only {', '.join(settings.allowed_extensions)} are accepted."
        )

    content_bytes = await read_upload_with_limit(file, settings.max_upload_size_bytes)

    try:
        raw_text = content_bytes.decode("utf-8", errors="replace")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to decode log file content: {str(e)}")

    state = await orchestrator.ingest_and_detect(raw_text, filename, user_id=current_user["id"])

    incidents = state.get("incidents", [])
    log_entries = state.get("log_entries", [])

    error_count = sum(1 for e in log_entries if e.severity in ("ERROR", "CRITICAL", "FATAL"))
    warning_count = sum(1 for e in log_entries if e.severity in ("WARN", "WARNING"))

    return LogUploadResponse(
        batch_id=state.get("batch_id", "unknown"),
        file_name=filename,
        total_lines=state.get("total_lines", 0),
        parsed_logs_count=len(log_entries),
        error_count=error_count,
        warning_count=warning_count,
        incidents_detected=len(incidents),
        incidents=incidents
    )


@router.get("/samples")
async def list_sample_logs(current_user: dict = Depends(get_current_user)):
    """List available demo sample logs."""
    sample_files = []
    if settings.sample_logs_dir.exists():
        for f in settings.sample_logs_dir.glob("*.log"):
            sample_files.append({
                "id": f.stem,
                "name": f.name,
                "size_kb": round(f.stat().st_size / 1024, 1),
                "description": f.stem.replace("_", " ").title()
            })
    return {"samples": sample_files}


@router.post("/logs/sample/{sample_name}", response_model=LogUploadResponse)
async def load_sample_log(
    sample_name: str,
    current_user: dict = Depends(get_current_user),
):
    """Load a built-in realistic sample log and process it for the authenticated user."""
    safe_name = os.path.basename(sample_name)
    if not safe_name.endswith(".log"):
        safe_name = f"{safe_name}.log"

    sample_path = settings.sample_logs_dir / safe_name
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail=f"Sample log '{sample_name}' not found.")

    with open(sample_path, "r", encoding="utf-8") as f:
        raw_text = f.read()

    state = await orchestrator.ingest_and_detect(raw_text, safe_name, user_id=current_user["id"])
    incidents = state.get("incidents", [])
    log_entries = state.get("log_entries", [])

    error_count = sum(1 for e in log_entries if e.severity in ("ERROR", "CRITICAL", "FATAL"))
    warning_count = sum(1 for e in log_entries if e.severity in ("WARN", "WARNING"))

    return LogUploadResponse(
        batch_id=state.get("batch_id", "unknown"),
        file_name=safe_name,
        total_lines=state.get("total_lines", 0),
        parsed_logs_count=len(log_entries),
        error_count=error_count,
        warning_count=warning_count,
        incidents_detected=len(incidents),
        incidents=incidents
    )


@router.get("/incidents", response_model=List[Incident])
async def list_incidents(current_user: dict = Depends(get_current_user)):
    """List all detected incidents belonging to the authenticated user."""
    incidents_data = get_all_incidents(user_id=current_user["id"])
    return [Incident(**inc) for inc in incidents_data]


@router.get("/incidents/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Get single incident details with its evidence logs (user-isolated)."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")

    if not inc_data.get("evidence_logs") and inc_data.get("evidence_log_ids"):
        hydrated_logs = get_logs_by_ids(inc_data["evidence_log_ids"], user_id=current_user["id"])
        inc_data["evidence_logs"] = hydrated_logs

    return Incident(**inc_data)


@router.post("/incidents/{incident_id}/investigate", response_model=WorkflowExecutionResponse)
async def investigate_incident(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Trigger the multi-agent investigation workflow for a specific incident (user-isolated)."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")

    if not inc_data.get("evidence_logs") and inc_data.get("evidence_log_ids"):
        inc_data["evidence_logs"] = get_logs_by_ids(inc_data["evidence_log_ids"], user_id=current_user["id"])

    incident = Incident(**inc_data)
    return await orchestrator.run_investigation_pipeline(incident, user_id=current_user["id"])


@router.get("/reports", response_model=List[IncidentReport])
async def list_reports(current_user: dict = Depends(get_current_user)):
    """List all persisted incident reports belonging to the authenticated user."""
    reports = get_all_incident_reports(user_id=current_user["id"])
    return [IncidentReport(**r) for r in reports]


@router.get("/incidents/{incident_id}/report", response_model=IncidentReport)
async def get_report(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Get existing report for an incident (user-isolated)."""
    rep_data = get_incident_report(incident_id, user_id=current_user["id"])
    if not rep_data:
        raise HTTPException(status_code=404, detail=f"Report for incident '{incident_id}' has not been generated yet.")
    return IncidentReport(**rep_data)


@router.post("/incidents/{incident_id}/report/retry", response_model=WorkflowExecutionResponse)
async def retry_incident_report(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Retry report generation for an existing incident (user-isolated)."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")

    if not inc_data.get("evidence_logs") and inc_data.get("evidence_log_ids"):
        inc_data["evidence_logs"] = get_logs_by_ids(inc_data["evidence_log_ids"], user_id=current_user["id"])

    incident = Incident(**inc_data)
    return await orchestrator.retry_report_generation(incident, user_id=current_user["id"])


@router.get("/incidents/{incident_id}/report/download")
async def download_report(
    incident_id: str,
    format: str = Query("markdown", pattern="^(markdown|json)$"),
    current_user: dict = Depends(get_current_user),
):
    """Download incident report as Markdown (.md) or JSON (.json) (user-isolated)."""
    rep_data = get_incident_report(incident_id, user_id=current_user["id"])
    if not rep_data:
        raise HTTPException(status_code=404, detail=f"Report for incident '{incident_id}' not found.")

    report = IncidentReport(**rep_data)

    if format == "markdown":
        md_content = generate_markdown_report(report)
        return Response(
            content=md_content,
            media_type="text/markdown",
            headers={"Content-Disposition": f'attachment; filename="incident_report_{incident_id}.md"'}
        )
    else:
        json_content = json.dumps(rep_data, indent=2)
        return Response(
            content=json_content,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="incident_report_{incident_id}.json"'}
        )


@router.get("/analytics")
async def get_analytics(current_user: dict = Depends(get_current_user)):
    """Returns historical incident analytics, error frequency series, severity trends, and service health."""
    return get_analytics_summary(user_id=current_user["id"])


@router.get("/observability")
async def get_observability(current_user: dict = Depends(get_current_user)):
    """Returns live API response-time metrics, agent execution stats, retry/failure counters, and recent OTel traces."""
    return telemetry.get_snapshot()


@router.post("/reset", dependencies=[Depends(verify_admin_access)])
async def reset_database(current_user: dict = Depends(get_current_user)):
    """Clear stored logs, incidents, and reports belonging to the authenticated user."""
    clear_all_data(user_id=current_user["id"])
    return {"status": "success", "message": "Your workspace records have been purged."}
