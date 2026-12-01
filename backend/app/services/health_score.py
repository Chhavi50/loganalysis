"""Configurable Service Health Score calculation engine (Feature 5).

Scoring Formula:
- Base score: 100 points per service.
- Evaluates unique incidents (deduplicated by incident ID) within the configured
  lookback window (default: last 24 hours via `HEALTH_SCORE_WINDOW_HOURS`).
- Penalties per recent incident severity:
  - CRITICAL: -20 points (`HEALTH_PENALTY_CRITICAL`)
  - HIGH:     -10 points (`HEALTH_PENALTY_HIGH`)
  - MEDIUM:   -5 points  (`HEALTH_PENALTY_MEDIUM`)
  - LOW:      -2 points  (`HEALTH_PENALTY_LOW`)
- Final score is clamped to [0, 100].
- Status classification:
  - 85–100: HEALTHY
  - 60–84:  DEGRADED
  - 0–59:   CRITICAL
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.config import settings
from app.database import get_all_incidents, get_all_logs


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    cleaned = ts.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def classify_health_status(score: int) -> str:
    if score >= 85:
        return "HEALTHY"
    if score >= 60:
        return "DEGRADED"
    return "CRITICAL"


def compute_service_health_entry(
    service_name: str,
    incidents: List[Dict[str, Any]],
    logs: List[Dict[str, Any]],
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Compute health score, status, breakdown, explanation, and suggested actions for one service."""
    now_dt = now or datetime.now(timezone.utc)
    cutoff = now_dt - timedelta(hours=settings.health_score_window_hours)

    # Deduplicate incidents by ID so duplicate records never double-penalize
    unique_incidents: Dict[str, Dict[str, Any]] = {}
    for inc in incidents:
        if inc.get("service") == service_name and inc.get("id"):
            unique_incidents[inc["id"]] = inc

    deduped = list(unique_incidents.values())
    recent_incidents: List[Dict[str, Any]] = []
    for inc in deduped:
        created_dt = _parse_iso(inc.get("created_at"))
        if created_dt is None or created_dt >= cutoff:
            recent_incidents.append(inc)

    penalties = {
        "CRITICAL": settings.health_penalty_critical,
        "HIGH": settings.health_penalty_high,
        "MEDIUM": settings.health_penalty_medium,
        "LOW": settings.health_penalty_low,
    }

    severity_breakdown = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    penalty_breakdown = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    affecting_incidents: List[Dict[str, Any]] = []
    total_penalty = 0

    for inc in recent_incidents:
        sev = str(inc.get("severity", "LOW")).upper()
        pts = penalties.get(sev, 0)
        if sev in severity_breakdown:
            severity_breakdown[sev] += 1
            penalty_breakdown[sev] += pts
        total_penalty += pts
        if pts > 0:
            affecting_incidents.append(
                {
                    "id": inc["id"],
                    "title": inc.get("title", "Incident"),
                    "severity": sev,
                    "status": inc.get("status", "DETECTED"),
                    "penalty_points": pts,
                    "created_at": inc.get("created_at"),
                }
            )

    score = max(0, min(100, 100 - total_penalty))
    status = classify_health_status(score)

    # Count recent error logs for this service
    svc_logs = [l for l in logs if l.get("service") == service_name]
    recent_error_count = sum(
        1 for l in svc_logs if str(l.get("severity", "")).upper() in ("ERROR", "CRITICAL", "FATAL")
    )

    timestamps = [inc.get("last_seen") or inc.get("created_at") for inc in deduped if inc.get("last_seen") or inc.get("created_at")]
    last_incident_ts = max(timestamps) if timestamps else None

    if total_penalty == 0:
        explanation = (
            f"Service '{service_name}' has a score of 100/100 ({status}) with no recent incidents "
            f"in the last {settings.health_score_window_hours}h."
        )
    else:
        parts = [
            f"{cnt} {sev} (-{penalty_breakdown[sev]} pts)"
            for sev, cnt in severity_breakdown.items()
            if cnt > 0
        ]
        explanation = (
            f"Score started at 100 and decreased by {total_penalty} points due to "
            f"{', '.join(parts)} within the last {settings.health_score_window_hours}h."
        )

    suggested_actions: List[str] = []
    if severity_breakdown["CRITICAL"] > 0:
        suggested_actions.append(
            f"Prioritize investigating {severity_breakdown['CRITICAL']} CRITICAL incident(s) in '{service_name}' via the AI Investigation pipeline."
        )
    if severity_breakdown["HIGH"] > 0:
        suggested_actions.append(
            f"Review and apply verified mitigations for {severity_breakdown['HIGH']} HIGH severity incident(s)."
        )
    if recent_error_count > 0:
        suggested_actions.append(
            f"Inspect {recent_error_count} recent error log(s) in Log Explorer to verify whether error rates are stabilizing."
        )
    if not suggested_actions:
        suggested_actions.append("Continue standard monitoring; no active remediation required.")

    return {
        "service_name": service_name,
        "health_score": score,
        "health_status": status,
        "total_incidents": len(deduped),
        "critical_incidents": severity_breakdown["CRITICAL"],
        "recent_error_count": recent_error_count,
        "last_incident_timestamp": last_incident_ts,
        "window_hours": settings.health_score_window_hours,
        "total_penalty": total_penalty,
        "severity_breakdown": severity_breakdown,
        "penalty_breakdown": penalty_breakdown,
        "affecting_incidents": affecting_incidents,
        "explanation": explanation,
        "suggested_actions": suggested_actions,
    }


def compute_all_services_health(user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Compute health scores for all services observed in logs or incidents for the user."""
    incidents = get_all_incidents(user_id=user_id)
    logs = get_all_logs(limit=1000, user_id=user_id)

    service_names = sorted(
        {
            *(inc.get("service") for inc in incidents if inc.get("service") and inc.get("service") != "unknown"),
            *(l.get("service") for l in logs if l.get("service") and l.get("service") != "unknown"),
        }
    )

    results = [compute_service_health_entry(svc, incidents, logs) for svc in service_names]
    results.sort(key=lambda item: (item["health_score"], -item["total_incidents"]))
    return results
