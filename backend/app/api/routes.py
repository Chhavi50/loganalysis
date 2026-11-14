"""FastAPI router endpoints for AI DevOps Agent."""
import os
import json
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, UploadFile, File, HTTPException, Query, Response
from fastapi.responses import PlainTextResponse

from app.config import settings
from app.models.schemas import (
    Incident, IncidentReport, LogEntry,
    LogUploadResponse, DashboardSummary, WorkflowExecutionResponse
)
from app.database import (
    get_all_logs, get_all_incidents, get_incident_by_id,
    get_incident_report, get_dashboard_metrics, clear_all_data,
    get_logs_by_ids
)
from app.orchestrator.workflow import orchestrator
from app.agents.reporting import generate_markdown_report

router = APIRouter(prefix="/api")

@router.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "app_name": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "llm_provider": settings.llm_provider,
        "max_upload_size_mb": settings.max_upload_size_bytes // (1024 * 1024)
    }

@router.get("/dashboard", response_model=DashboardSummary)
async def get_dashboard():
    """Returns aggregated real metrics computed from ingested logs and incidents."""
    metrics = get_dashboard_metrics()
    return DashboardSummary(**metrics)

@router.get("/logs")
async def list_logs(
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    severity: Optional[str] = Query(None),
    service: Optional[str] = Query(None),
    search: Optional[str] = Query(None)
):
    """Retrieve ingested logs with filtering and pagination."""
    logs = get_all_logs(limit=limit, offset=offset, severity=severity, service=service, search=search)
    return {"logs": logs, "count": len(logs), "offset": offset, "limit": limit}

@router.post("/logs/upload", response_model=LogUploadResponse)
async def upload_log_file(file: UploadFile = File(...)):
    """Upload a raw .log or .txt file and run Ingestion + Anomaly Detection."""
    # Check extension
    filename = file.filename or "unknown.log"
    if not any(filename.lower().endswith(ext) for ext in settings.allowed_extensions):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file extension. Only {', '.join(settings.allowed_extensions)} are accepted."
        )

    # Read content
    content_bytes = await file.read()
    if len(content_bytes) > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum upload size of {settings.max_upload_size_bytes // (1024 * 1024)}MB."
        )

    try:
        raw_text = content_bytes.decode("utf-8", errors="replace")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to decode log file content: {str(e)}")

    # Execute workflow
    state = await orchestrator.ingest_and_detect(raw_text, filename)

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
async def list_sample_logs():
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
async def load_sample_log(sample_name: str):
    """Load a built-in realistic sample log and process it."""
    # Prevent path traversal
    safe_name = os.path.basename(sample_name)
    if not safe_name.endswith(".log"):
        safe_name = f"{safe_name}.log"
        
    sample_path = settings.sample_logs_dir / safe_name
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail=f"Sample log '{sample_name}' not found.")

    with open(sample_path, "r", encoding="utf-8") as f:
        raw_text = f.read()

    state = await orchestrator.ingest_and_detect(raw_text, safe_name)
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
async def list_incidents():
    """List all detected incidents."""
    incidents_data = get_all_incidents()
    return [Incident(**inc) for inc in incidents_data]

@router.get("/incidents/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str):
    """Get single incident details with its evidence logs."""
    inc_data = get_incident_by_id(incident_id)
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    
    # If evidence_logs is empty in stored JSON, hydrate from parsed_logs
    if not inc_data.get("evidence_logs") and inc_data.get("evidence_log_ids"):
        hydrated_logs = get_logs_by_ids(inc_data["evidence_log_ids"])
        inc_data["evidence_logs"] = hydrated_logs

    return Incident(**inc_data)

@router.post("/incidents/{incident_id}/investigate", response_model=WorkflowExecutionResponse)
async def investigate_incident(incident_id: str):
    """Trigger the multi-agent investigation workflow for a specific incident."""
    inc_data = get_incident_by_id(incident_id)
    if not inc_data:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    
    if not inc_data.get("evidence_logs") and inc_data.get("evidence_log_ids"):
        inc_data["evidence_logs"] = get_logs_by_ids(inc_data["evidence_log_ids"])

    incident = Incident(**inc_data)
    result = await orchestrator.run_investigation_pipeline(incident)
    return result

@router.get("/incidents/{incident_id}/report", response_model=IncidentReport)
async def get_report(incident_id: str):
    """Get existing report for an incident."""
    rep_data = get_incident_report(incident_id)
    if not rep_data:
        raise HTTPException(status_code=404, detail=f"Report for incident '{incident_id}' has not been generated yet.")
    return IncidentReport(**rep_data)

@router.get("/incidents/{incident_id}/report/download")
async def download_report(incident_id: str, format: str = Query("markdown", pattern="^(markdown|json)$")):
    """Download incident report as Markdown (.md) or JSON (.json)."""
    rep_data = get_incident_report(incident_id)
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

@router.post("/reset")
async def reset_database():
    """Clear all stored logs, incidents, and reports to start fresh."""
    clear_all_data()
    return {"status": "success", "message": "All database records have been purged."}
