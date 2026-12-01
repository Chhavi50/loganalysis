"""Security Center API routes (Protected & User-Isolated)."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.database import get_security_alerts, update_security_alert_status

security_router = APIRouter(prefix="/api/security", tags=["Security Center"])

VALID_ALERT_STATUSES = ("New", "Investigating", "Resolved", "False Positive")


class AlertStatusUpdateRequest(BaseModel):
    status: str = Field(..., description="New, Investigating, Resolved, or False Positive")


@security_router.get("/alerts")
async def list_security_alerts(
    severity: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    """List security alerts belonging to the authenticated user."""
    alerts = get_security_alerts(
        user_id=current_user["id"],
        severity=severity,
        category=category,
        status=status,
        start_date=start_date,
        end_date=end_date,
        search=search,
    )
    return {"alerts": alerts, "count": len(alerts)}


@security_router.get("/summary")
async def get_security_summary(current_user: dict = Depends(get_current_user)):
    """Return aggregated SOC summary metrics, category distribution, and event trends."""
    alerts = get_security_alerts(user_id=current_user["id"])

    critical_alerts = sum(1 for a in alerts if a["severity"] == "CRITICAL")
    high_alerts = sum(1 for a in alerts if a["severity"] == "HIGH")
    suspicious_ips = sorted({a["source_ip"] for a in alerts if a.get("source_ip")})

    category_dist: Dict[str, int] = {}
    status_dist: Dict[str, int] = {s: 0 for s in VALID_ALERT_STATUSES}
    severity_dist: Dict[str, int] = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    trend_buckets: Dict[str, int] = {}

    for a in alerts:
        cat = a["category"]
        category_dist[cat] = category_dist.get(cat, 0) + 1

        st = a["status"]
        if st in status_dist:
            status_dist[st] += 1

        sev = a["severity"]
        if sev in severity_dist:
            severity_dist[sev] += 1

        bucket = (a.get("timestamp") or "")[:16].replace("T", " ")
        if bucket:
            trend_buckets[bucket] = trend_buckets.get(bucket, 0) + 1

    trends = [{"bucket": k, "count": v} for k, v in sorted(trend_buckets.items())[-14:]]

    return {
        "total_alerts": len(alerts),
        "critical_alerts": critical_alerts,
        "high_alerts": high_alerts,
        "suspicious_ip_count": len(suspicious_ips),
        "suspicious_ips": suspicious_ips,
        "category_distribution": category_dist,
        "status_distribution": status_dist,
        "severity_distribution": severity_dist,
        "trends": trends,
        "recent_events": alerts[:10],
    }


@security_router.patch("/alerts/{alert_id}/status")
async def patch_security_alert_status(
    alert_id: str,
    payload: AlertStatusUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    """Update status of a security alert (New, Investigating, Resolved, False Positive)."""
    if payload.status not in VALID_ALERT_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Must be one of: {', '.join(VALID_ALERT_STATUSES)}",
        )
    updated = update_security_alert_status(
        alert_id=alert_id,
        user_id=current_user["id"],
        status=payload.status,
        updated_at=datetime.now(timezone.utc).isoformat(),
    )
    if not updated:
        raise HTTPException(status_code=404, detail=f"Security alert '{alert_id}' not found.")
    return updated


@security_router.get("/report")
async def get_security_report(current_user: dict = Depends(get_current_user)):
    """Generate a structured security summary report for the authenticated user."""
    alerts = get_security_alerts(user_id=current_user["id"])
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_alerts": len(alerts),
        "critical_alerts": sum(1 for a in alerts if a["severity"] == "CRITICAL"),
        "high_alerts": sum(1 for a in alerts if a["severity"] == "HIGH"),
        "suspicious_ips": sorted({a["source_ip"] for a in alerts if a.get("source_ip")}),
        "alerts": alerts,
        "disclaimer": (
            "Security alerts reflect suspicious log patterns only and require analyst verification. "
            "They do not prove a successful attack. No automated IP blocking or command execution is performed."
        ),
    }


@security_router.get("/report/download")
async def download_security_report(
    format: str = Query("markdown", pattern="^(markdown|json)$"),
    current_user: dict = Depends(get_current_user),
):
    """Download security report as Markdown or JSON."""
    report = await get_security_report(current_user)
    if format == "json":
        return Response(
            content=json.dumps(report, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": 'attachment; filename="security_report.json"'},
        )

    lines = [
        "# Security Center Threat Report",
        f"**Generated At**: {report['generated_at']}",
        f"**Total Alerts**: {report['total_alerts']} | **Critical**: {report['critical_alerts']} | **High**: {report['high_alerts']}",
        f"**Suspicious IPs**: {', '.join(report['suspicious_ips']) or 'None'}\n",
        f"> {report['disclaimer']}\n",
        "## Detected Security Alerts",
    ]
    if not report["alerts"]:
        lines.append("_No security alerts detected._")
    for a in report["alerts"]:
        lines.extend([
            f"### [{a['severity']}] {a['category']} ({a['id']})",
            f"- **Rule**: `{a['detection_rule']}` | **Status**: `{a['status']}`",
            f"- **Service**: `{a['service']}` | **Source IP**: `{a.get('source_ip') or 'N/A'}` | **Timestamp**: `{a['timestamp']}`",
            f"- **Explanation**: {a['explanation']}",
            f"- **Sanitized Evidence**: `{a['sanitized_evidence']}`",
            "",
        ])

    return Response(
        content="\n".join(lines),
        media_type="text/markdown",
        headers={"Content-Disposition": 'attachment; filename="security_report.md"'},
    )
