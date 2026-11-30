"""Anomaly Detection Agent using transparent rule-based heuristics and sliding-window statistical thresholds."""
from typing import Dict, Any, List, Optional, Tuple
import re
import uuid
from datetime import datetime, timezone
from app.agents.base import BaseAgent
from app.models.schemas import (
    AgentHandoffSummary, LogEntry, LogLevel, Incident,
    SeverityLevel, DetectionMethod, IncidentStatus
)
from app.config import settings


def _parse_timestamp(ts_str: Optional[str]) -> Optional[datetime]:
    """Best-effort parse of ISO-8601 or syslog timestamps into UTC-aware datetimes."""
    if not ts_str:
        return None
    cleaned = ts_str.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        pass
    for fmt in ("%b %d %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(cleaned, fmt)
            return dt.replace(year=datetime.now(timezone.utc).year, tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


class AnomalyDetectionAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Anomaly Detection Agent",
            description="Detects critical logs, HTTP 5xx errors, exceptions, and sliding-window frequency spikes; clusters them into candidate incidents."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        log_entries: List[LogEntry] = state.get("log_entries", [])

        if not log_entries:
            state["incidents"] = []
            return state

        # 1. Identify error and anomaly candidates
        error_logs: List[LogEntry] = []
        for entry in log_entries:
            is_error_sev = entry.severity in (LogLevel.ERROR, LogLevel.CRITICAL, LogLevel.FATAL)
            is_http_5xx = entry.metadata.get("http_status", 0) >= 500
            has_exception = bool(entry.metadata.get("exception_type"))

            lower_msg = entry.message.lower()
            is_critical_keyword = any(kw in lower_msg for kw in [
                "timeout", "poolexhausted", "out of memory", "sigkill", "circuit breaker", "cascade"
            ])

            if is_error_sev or is_http_5xx or has_exception or (entry.severity == LogLevel.WARN and is_critical_keyword):
                error_logs.append(entry)

        # 2. Sliding-window statistical frequency analysis
        max_window_count, window_spike_detected = self._detect_sliding_window_spike(
            error_logs,
            window_seconds=settings.error_spike_window_seconds,
            threshold=settings.error_spike_threshold,
        )

        # 3. Cluster related errors by service AND temporal proximity (incident_grouping_window_seconds)
        clusters = self._cluster_by_service_and_time(
            error_logs,
            grouping_window_seconds=settings.incident_grouping_window_seconds,
        )

        # 4. Generate structured incident for each cluster
        grouped_incidents: List[Incident] = []
        now_iso = datetime.now(timezone.utc).isoformat()
        detected_exceptions: List[str] = []

        for svc, group in clusters:
            if not group:
                continue

            first_seen = group[0].timestamp or now_iso
            last_seen = group[-1].timestamp or now_iso
            error_count = len(group)

            cluster_max_win, cluster_spike = self._detect_sliding_window_spike(
                group,
                window_seconds=settings.error_spike_window_seconds,
                threshold=settings.error_spike_threshold,
            )
            spike_flag = cluster_spike or window_spike_detected

            title, severity, reason, method = self._classify_incident(
                group, spike_flag, cluster_max_win
            )

            for e in group:
                exc = e.metadata.get("exception_type")
                if exc and exc not in detected_exceptions:
                    detected_exceptions.append(exc)

            incident = Incident(
                id=f"inc_{uuid.uuid4().hex[:10]}",
                title=title,
                service=svc,
                severity=severity,
                status=IncidentStatus.DETECTED,
                created_at=now_iso,
                first_seen=first_seen,
                last_seen=last_seen,
                error_count=error_count,
                detection_method=method,
                detection_reason=reason,
                ml_anomaly_score=None,  # Explicitly distinguished: No ML model claimed
                ml_model_used="None (Rule-based signature + sliding-window threshold)",
                evidence_log_ids=[e.id for e in group],
                evidence_logs=group
            )
            grouped_incidents.append(incident)

        # Rank incidents by severity then error count
        sev_order = {
            SeverityLevel.CRITICAL: 0,
            SeverityLevel.HIGH: 1,
            SeverityLevel.MEDIUM: 2,
            SeverityLevel.LOW: 3,
            SeverityLevel.INFO: 4,
        }
        grouped_incidents.sort(key=lambda i: (sev_order.get(i.severity, 99), -i.error_count))

        state["incidents"] = grouped_incidents
        state["detected_incidents_count"] = len(grouped_incidents)
        state["anomaly_summary"] = {
            "total_error_logs": len(error_logs),
            "max_errors_in_window": max_window_count,
            "spike_window_seconds": settings.error_spike_window_seconds,
            "spike_threshold_triggered": window_spike_detected,
            "incidents_created": len(grouped_incidents),
        }

        handoffs = state.setdefault("handoffs", [])
        handoffs.append(
            AgentHandoffSummary(
                from_agent=self.name,
                to_agent="Code Context Agent",
                extracted_signals={
                    "total_error_logs": len(error_logs),
                    "max_errors_in_window": max_window_count,
                    "spike_detected": window_spike_detected,
                    "exception_types": detected_exceptions,
                    "services": list({inc.service for inc in grouped_incidents}),
                },
            ).model_dump()
        )

        return state

    def _detect_sliding_window_spike(
        self, logs: List[LogEntry], window_seconds: int, threshold: int
    ) -> Tuple[int, bool]:
        """Compute max error count within any sliding window of `window_seconds`."""
        if not logs:
            return 0, False

        timed = [(_parse_timestamp(e.timestamp), e) for e in logs]
        valid_times = sorted([dt for dt, _ in timed if dt is not None])

        if not valid_times:
            count = len(logs)
            return count, count >= threshold

        max_in_window = 1
        left = 0
        for right in range(len(valid_times)):
            while (valid_times[right] - valid_times[left]).total_seconds() > window_seconds:
                left += 1
            max_in_window = max(max_in_window, right - left + 1)

        return max_in_window, max_in_window >= threshold

    def _cluster_by_service_and_time(
        self, error_logs: List[LogEntry], grouping_window_seconds: int
    ) -> List[Tuple[str, List[LogEntry]]]:
        """Group errors by service, splitting into separate incidents when separated by > grouping_window_seconds."""
        by_service: Dict[str, List[LogEntry]] = {}
        for err in error_logs:
            svc = err.service or "unknown"
            by_service.setdefault(svc, []).append(err)

        clusters: List[Tuple[str, List[LogEntry]]] = []
        for svc, svc_logs in by_service.items():
            current_group: List[LogEntry] = []
            prev_dt: Optional[datetime] = None

            for entry in svc_logs:
                curr_dt = _parse_timestamp(entry.timestamp)
                if (
                    current_group
                    and prev_dt is not None
                    and curr_dt is not None
                    and abs((curr_dt - prev_dt).total_seconds()) > grouping_window_seconds
                ):
                    clusters.append((svc, current_group))
                    current_group = [entry]
                else:
                    current_group.append(entry)
                if curr_dt is not None:
                    prev_dt = curr_dt

            if current_group:
                clusters.append((svc, current_group))

        return clusters

    def _classify_incident(
        self, logs: List[LogEntry], spike_detected: bool, max_in_window: int
    ) -> tuple[str, SeverityLevel, str, DetectionMethod]:
        """Transparent heuristic and sliding-window statistical classification logic."""
        combined_text = " ".join([l.message for l in logs]).lower()
        error_count = len(logs)
        has_fatal = any(l.severity in (LogLevel.CRITICAL, LogLevel.FATAL) for l in logs)
        svc = logs[0].service

        method = DetectionMethod.HYBRID if spike_detected else DetectionMethod.RULE_BASED
        window_note = (
            f"Sliding window peak: {max_in_window} errors/{settings.error_spike_window_seconds}s "
            f"(threshold={settings.error_spike_threshold})."
        )

        if "poolexhausted" in combined_text or ("pool" in combined_text and "exhaust" in combined_text):
            title = f"Database Connection Pool Exhaustion in {svc}"
            severity = SeverityLevel.CRITICAL if error_count >= 3 or has_fatal else SeverityLevel.HIGH
            reason = f"Detected connection pool starvation across {error_count} error log(s). {window_note}"
            return title, severity, reason, method

        if "operationalerror" in combined_text or "connection to database host" in combined_text or "timed out" in combined_text or "timeout" in combined_text:
            timeout_match = re.search(r'(\d+\s*(?:ms|s|seconds?))', combined_text)
            timeout_detail = f" ({timeout_match.group(1)})" if timeout_match else ""
            title = f"Database Connection Timeout in {svc}"
            severity = SeverityLevel.CRITICAL if has_fatal else SeverityLevel.HIGH
            reason = f"Database connectivity/timeout failure{timeout_detail} across {error_count} related error(s). {window_note}"
            return title, severity, reason, method

        if "signatureverificationerror" in combined_text or ("jwt" in combined_text and ("500" in combined_text or "auth" in combined_text)):
            title = f"Authentication Cascade Failure (HTTP 500) in {svc}"
            severity = SeverityLevel.CRITICAL if error_count >= 3 or has_fatal else SeverityLevel.HIGH
            reason = f"Cryptographic/JWT verification failure caused {error_count} error(s). {window_note}"
            return title, severity, reason, method

        if "memoryerror" in combined_text or "oom" in combined_text or "sigkill" in combined_text:
            title = f"Out of Memory (OOM) Container Crash in {svc}"
            severity = SeverityLevel.CRITICAL
            reason = f"Memory exhaustion / OOM termination detected across {error_count} error(s). {window_note}"
            return title, severity, reason, method

        if any(l.metadata.get("http_status", 0) >= 500 for l in logs):
            statuses = sorted({str(l.metadata.get("http_status")) for l in logs if l.metadata.get("http_status", 0) >= 500})
            title = f"HTTP 5xx Server Error Surge in {svc}"
            severity = SeverityLevel.HIGH if error_count >= 2 or has_fatal else SeverityLevel.MEDIUM
            reason = f"Identified {error_count} HTTP 5xx response(s) ({', '.join(statuses)}). {window_note}"
            return title, severity, reason, method

        title = f"Error Surge Detected in {svc}"
        severity = SeverityLevel.HIGH if error_count >= settings.error_spike_threshold or has_fatal else SeverityLevel.MEDIUM
        reason = f"Identified {error_count} error log(s) matching anomaly patterns. {window_note}"
        return title, severity, reason, method
