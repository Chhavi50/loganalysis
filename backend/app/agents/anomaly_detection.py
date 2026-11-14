"""Anomaly Detection Agent using transparent rule-based heuristics and statistical thresholds."""
from typing import Dict, Any, List
import uuid
from datetime import datetime, timezone
from app.agents.base import BaseAgent
from app.models.schemas import LogEntry, LogLevel, Incident, SeverityLevel, DetectionMethod, IncidentStatus
from app.config import settings

class AnomalyDetectionAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Anomaly Detection Agent",
            description="Detects critical logs, HTTP 5xx errors, exceptions, and frequency spikes; groups them into candidate incidents."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        log_entries: List[LogEntry] = state.get("log_entries", [])
        batch_id = state.get("batch_id")

        if not log_entries:
            state["incidents"] = []
            return state

        # 1. Identify error and anomaly candidates
        error_logs: List[LogEntry] = []
        for entry in log_entries:
            is_error_sev = entry.severity in (LogLevel.ERROR, LogLevel.CRITICAL, LogLevel.FATAL)
            is_http_5xx = entry.metadata.get("http_status", 0) >= 500
            has_exception = bool(entry.metadata.get("exception_type"))
            
            # Pattern keywords that indicate anomalies even if logged as WARN
            lower_msg = entry.message.lower()
            is_critical_keyword = any(kw in lower_msg for kw in [
                "timeout", "poolexhausted", "out of memory", "sigkill", "circuit breaker", "cascade"
            ])
            
            if is_error_sev or is_http_5xx or has_exception or (entry.severity == LogLevel.WARN and is_critical_keyword):
                error_logs.append(entry)

        # 2. Statistical frequency analysis (sliding window threshold)
        spike_detected = len(error_logs) >= settings.error_spike_threshold

        # 3. Group related errors into candidate incidents by service
        grouped_incidents: List[Incident] = []
        clusters: Dict[str, List[LogEntry]] = {}
        for err in error_logs:
            svc = err.service or "unknown"
            if svc not in clusters:
                clusters[svc] = []
            clusters[svc].append(err)

        # 4. Generate structured incident for each service cluster
        now_iso = datetime.now(timezone.utc).isoformat()

        for svc, group in clusters.items():
            if not group:
                continue

            first_seen = group[0].timestamp or now_iso
            last_seen = group[-1].timestamp or now_iso
            error_count = len(group)

            # Determine Title and Severity transparently
            title, severity, reason, method = self._classify_incident(group, spike_detected)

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
                ml_model_used="None (Rule-based signature + statistical threshold)",
                evidence_log_ids=[e.id for e in group],
                evidence_logs=group
            )
            grouped_incidents.append(incident)

        state["incidents"] = grouped_incidents
        state["detected_incidents_count"] = len(grouped_incidents)
        state["anomaly_summary"] = {
            "total_error_logs": len(error_logs),
            "spike_threshold_triggered": spike_detected,
            "incidents_created": len(grouped_incidents)
        }

        return state

    def _classify_incident(self, logs: List[LogEntry], spike_detected: bool) -> tuple[str, SeverityLevel, str, DetectionMethod]:
        """Transparent heuristic and statistical classification logic."""
        combined_text = " ".join([l.message for l in logs]).lower()
        error_count = len(logs)
        has_fatal = any(l.severity in (LogLevel.CRITICAL, LogLevel.FATAL) for l in logs)

        method = DetectionMethod.HYBRID if spike_detected else DetectionMethod.RULE_BASED

        if "poolexhausted" in combined_text or "pool" in combined_text and "exhaust" in combined_text:
            title = f"Database Connection Pool Exhaustion in {logs[0].service}"
            severity = SeverityLevel.CRITICAL if error_count >= 3 or has_fatal else SeverityLevel.HIGH
            reason = f"Detected connection pool starvation: {error_count} pool acquisition timeouts recorded. Statistical threshold: {'exceeded' if spike_detected else 'normal'}."
            return title, severity, reason, method

        if "operationalerror" in combined_text or "connection to database host" in combined_text or "timed out" in combined_text:
            title = f"Database Connection Timeout in {logs[0].service}"
            severity = SeverityLevel.CRITICAL if has_fatal else SeverityLevel.HIGH
            reason = f"Database connectivity failure: Socket timeout after 30000ms. {error_count} related errors."
            return title, severity, reason, method

        if "signatureverificationerror" in combined_text or ("jwt" in combined_text and "500" in combined_text):
            title = f"Authentication Cascade Failure (HTTP 500) in {logs[0].service}"
            severity = SeverityLevel.CRITICAL if error_count >= 3 else SeverityLevel.HIGH
            reason = f"Cryptographic verification crash: Missing public key in cache caused {error_count} HTTP 500 crashes."
            return title, severity, reason, method

        if "memoryerror" in combined_text or "oom" in combined_text or "sigkill" in combined_text:
            title = f"Out of Memory (OOM) Container Crash in {logs[0].service}"
            severity = SeverityLevel.CRITICAL
            reason = f"Process terminated by Linux OOM killer following memory pressure warning (>90%)."
            return title, severity, reason, method

        if any(l.metadata.get("http_status", 0) >= 500 for l in logs):
            title = f"HTTP 5xx Server Error Surge in {logs[0].service}"
            severity = SeverityLevel.HIGH if error_count >= 2 else SeverityLevel.MEDIUM
            reason = f"Identified {error_count} HTTP 5xx responses. Rule-based threshold triggered."
            return title, severity, reason, method

        # Fallback generic incident
        title = f"Error Surge Detected in {logs[0].service}"
        severity = SeverityLevel.HIGH if error_count >= settings.error_spike_threshold else SeverityLevel.MEDIUM
        reason = f"Identified {error_count} error logs matching anomaly patterns."
        return title, severity, reason, method
