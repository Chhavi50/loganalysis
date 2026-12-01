"""FastAPI router endpoints for AI DevOps Agent (Auth-Protected & User-Isolated)."""
import os
import json
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Query, Response

from app.auth import get_current_user
from app.config import settings
from app.security import read_upload_with_limit, sanitize_filename, verify_admin_access
from app.models.schemas import (
    AssignIncidentRequest, CommentPayload, Incident, IncidentAssignment, IncidentComment, IncidentReport,
    LogUploadResponse, DashboardSummary, WorkflowExecutionResponse
)
from app.database import (
    get_all_logs, get_user_batches, get_all_incidents, get_incident_by_id,
    get_incident_report, get_all_incident_reports, get_dashboard_metrics, get_analytics_summary,
    clear_all_data, get_logs_by_ids,
    list_registered_users, get_user_by_id, assign_incident, unassign_incident, get_incident_assignment,
    create_incident_comment, get_incident_comments, get_comment_by_id, update_incident_comment, delete_incident_comment
)
from app.orchestrator.workflow import orchestrator
from app.agents.reporting import generate_markdown_report
from app.observability import telemetry
from app.services.health_score import compute_all_services_health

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


@router.get("/batches")
async def list_upload_batches(current_user: dict = Depends(get_current_user)):
    """Retrieve upload batch history for the authenticated user."""
    batches = get_user_batches(user_id=current_user["id"])
    return {"batches": batches, "count": len(batches)}


@router.get("/logs")
async def list_logs(
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    severity: Optional[str] = Query(None),
    service: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    """Retrieve ingested logs for the authenticated user with filtering and pagination."""
    logs = get_all_logs(
        limit=limit,
        offset=offset,
        severity=severity,
        service=service,
        search=search,
        start_date=start_date,
        end_date=end_date,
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


@router.get("/users")
async def get_users_for_assignment(current_user: dict = Depends(get_current_user)):
    """List registered users available for incident assignment."""
    return {"users": list_registered_users()}


@router.get("/incidents/{incident_id}/assignment")
async def read_incident_assignment(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Retrieve current assignment for an incident."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    assignment = get_incident_assignment(incident_id)
    return {"assigned": assignment is not None, "assignment": assignment}


@router.post("/incidents/{incident_id}/assign", response_model=IncidentAssignment)
@router.put("/incidents/{incident_id}/assign", response_model=IncidentAssignment)
async def assign_or_reassign_incident(
    incident_id: str,
    payload: AssignIncidentRequest,
    current_user: dict = Depends(get_current_user),
):
    """Assign or reassign an incident to a registered user."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")

    target_user = get_user_by_id(payload.assigned_to_user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail=f"User '{payload.assigned_to_user_id}' not found.")

    now_iso = datetime.now(timezone.utc).isoformat()
    assignment = assign_incident(
        incident_id=incident_id,
        assigned_to_user_id=target_user["id"],
        assigned_by_user_id=current_user["id"],
        assigned_at=now_iso,
    )
    return IncidentAssignment(**assignment)


@router.delete("/incidents/{incident_id}/assign")
async def remove_incident_assignment(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Remove assignment from an incident."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    unassign_incident(incident_id)
    return {"status": "success", "assigned": False, "assignment": None}


@router.get("/incidents/{incident_id}/comments", response_model=List[IncidentComment])
async def list_incident_comments(incident_id: str, current_user: dict = Depends(get_current_user)):
    """Retrieve comments for an incident in chronological order."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return [IncidentComment(**c) for c in get_incident_comments(incident_id)]


@router.post("/incidents/{incident_id}/comments", response_model=IncidentComment, status_code=201)
async def add_incident_comment(
    incident_id: str,
    payload: CommentPayload,
    current_user: dict = Depends(get_current_user),
):
    """Add a comment to an incident."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    cleaned = payload.content.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Comment content cannot be empty.")

    now_iso = datetime.now(timezone.utc).isoformat()
    created = create_incident_comment(
        comment_id=f"cmt_{uuid.uuid4().hex[:12]}",
        incident_id=incident_id,
        user_id=current_user["id"],
        content=cleaned,
        now_iso=now_iso,
    )
    return IncidentComment(**created)


@router.put("/incidents/{incident_id}/comments/{comment_id}", response_model=IncidentComment)
async def edit_incident_comment(
    incident_id: str,
    comment_id: str,
    payload: CommentPayload,
    current_user: dict = Depends(get_current_user),
):
    """Edit own comment on an incident."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    existing = get_comment_by_id(comment_id)
    if not existing or existing["incident_id"] != incident_id:
        raise HTTPException(status_code=404, detail=f"Comment '{comment_id}' not found.")
    if existing["user_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You can only edit your own comments.")

    cleaned = payload.content.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Comment content cannot be empty.")
    updated = update_incident_comment(comment_id, cleaned, datetime.now(timezone.utc).isoformat())
    return IncidentComment(**updated)


@router.delete("/incidents/{incident_id}/comments/{comment_id}")
async def remove_incident_comment(
    incident_id: str,
    comment_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Delete own comment on an incident."""
    inc_data = get_incident_by_id(incident_id, user_id=current_user["id"])
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    existing = get_comment_by_id(comment_id)
    if not existing or existing["incident_id"] != incident_id:
        raise HTTPException(status_code=404, detail=f"Comment '{comment_id}' not found.")
    if existing["user_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You can only delete your own comments.")

    delete_incident_comment(comment_id)
    return {"status": "success", "deleted_id": comment_id}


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


@router.get("/services/health")
async def get_all_services_health(current_user: dict = Depends(get_current_user)):
    """Retrieve computed health scores, statuses, and explanations for all observed services."""
    services = compute_all_services_health(user_id=current_user["id"])
    return {"services": services, "count": len(services)}


@router.get("/services/{service_name}/health")
async def get_single_service_health(service_name: str, current_user: dict = Depends(get_current_user)):
    """Retrieve detailed health score breakdown and explanation for an individual service."""
    services = compute_all_services_health(user_id=current_user["id"])
    for svc in services:
        if svc["service_name"] == service_name:
            return svc
    raise HTTPException(status_code=404, detail=f"Service '{service_name}' not found.")


@router.get("/analytics")
async def get_analytics(current_user: dict = Depends(get_current_user)):
    """Returns historical incident analytics, error frequency series, severity trends, and unified service health."""
    summary = get_analytics_summary(user_id=current_user["id"])
    unified_scores = {
        item["service_name"]: item
        for item in compute_all_services_health(user_id=current_user["id"])
    }
    for svc in summary.get("service_health", []):
        scored = unified_scores.get(svc["service"])
        if scored:
            svc["health_status"] = scored["health_status"]
            svc["health_score"] = scored["health_score"]
    return summary


@router.get("/observability")
async def get_observability(current_user: dict = Depends(get_current_user)):
    """Returns live API response-time metrics, agent execution stats, retry/failure counters, and recent OTel traces."""
    return telemetry.get_snapshot()


@router.post("/reset", dependencies=[Depends(verify_admin_access)])
async def reset_database(current_user: dict = Depends(get_current_user)):
    """Clear stored logs, incidents, and reports belonging to the authenticated user."""
    clear_all_data(user_id=current_user["id"])
    return {"status": "success", "message": "Your workspace records have been purged."}
