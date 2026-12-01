"""Modular rule-based Cybersecurity Threat Detection Service.

Detects six explainable threat categories from real application logs:
  A. Brute Force Detection
  B. SQL Injection Detection
  C. Cross-Site Scripting (XSS) Detection
  D. Unauthorized Access Detection (401 / 403)
  E. Suspicious IP Activity
  F. Privilege Escalation Indicators

Safeguards:
- Never automatically blocks IP addresses or executes remediation commands.
- Never claims a suspicious pattern proves a successful attack.
- Sanitizes sensitive credentials, tokens, and API keys before storing/displaying evidence.
- Deduplicates alerts using deterministic fingerprints.
"""
from __future__ import annotations

import hashlib
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.config import settings
from app.models.schemas import LogEntry

IP_PATTERN = re.compile(r"\b(\d{1,3}(?:\.\d{1,3}){3})\b")

# Sensitive data masking patterns
_SENSITIVE_PATTERNS = [
    (re.compile(r"(Bearer\s+)[A-Za-z0-9._-]+", re.IGNORECASE), r"\1***REDACTED***"),
    (re.compile(r"((?:password|passwd|pwd|token|secret|api_key|apikey)\s*[=:]\s*)([^\s,;'\"]+)", re.IGNORECASE), r"\1***REDACTED***"),
    (re.compile(r"(eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"), "***JWT_REDACTED***"),
]

# Rule definitions
_SQLI_PATTERNS = [
    re.compile(r"\bunion\s+(?:all\s+)?select\b", re.IGNORECASE),
    re.compile(r"(?:'|\")\s*or\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+", re.IGNORECASE),
    re.compile(r";\s*drop\s+(?:table|database)\b", re.IGNORECASE),
    re.compile(r"\b(?:sleep|benchmark|waitfor\s+delay)\s*\(", re.IGNORECASE),
    re.compile(r"(?:'|\")\s*--", re.IGNORECASE),
]

_XSS_PATTERNS = [
    re.compile(r"<\s*script\b", re.IGNORECASE),
    re.compile(r"javascript\s*:", re.IGNORECASE),
    re.compile(r"\bon(?:error|load|click|mouseover)\s*=", re.IGNORECASE),
    re.compile(r"<\s*iframe\b", re.IGNORECASE),
    re.compile(r"document\.cookie", re.IGNORECASE),
]

_BRUTE_FORCE_KEYWORDS = (
    "failed login",
    "invalid password",
    "authentication failed",
    "bad credentials",
    "login failed",
    "invalid credentials",
)

_PRIV_ESC_PATTERNS = [
    re.compile(r"\b(?:sudo|su\s+root|privilege\s+escalat|role\s*=\s*admin|granted\s+admin|chmod\s+777|setuid)\b", re.IGNORECASE),
    re.compile(r"\b(?:unexpected\s+admin|admin\s+access\s+granted|permission\s+changed)\b", re.IGNORECASE),
]


def sanitize_log_evidence(text: str) -> str:
    """Mask passwords, bearer tokens, JWTs, and API keys before displaying log evidence."""
    cleaned = text
    for pattern, repl in _SENSITIVE_PATTERNS:
        cleaned = pattern.sub(repl, cleaned)
    return cleaned[:500]


def _extract_ip(text: str) -> Optional[str]:
    match = IP_PATTERN.search(text)
    return match.group(1) if match else None


def _make_fingerprint(user_id: Optional[str], category: str, rule: str, service: str, source_ip: Optional[str], evidence_key: str) -> str:
    raw = f"{user_id or 'anon'}|{category}|{rule}|{service}|{source_ip or 'none'}|{evidence_key[:120]}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def _build_alert(
    *,
    user_id: Optional[str],
    batch_id: Optional[str],
    category: str,
    severity: str,
    timestamp: str,
    source_ip: Optional[str],
    service: str,
    evidence: str,
    detection_rule: str,
    explanation: str,
    recommended_steps: List[str],
    dedup_key: str,
) -> Dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    sanitized = sanitize_log_evidence(evidence)
    return {
        "id": f"sec_{uuid.uuid4().hex[:10]}",
        "user_id": user_id,
        "batch_id": batch_id,
        "fingerprint": _make_fingerprint(user_id, category, detection_rule, service, source_ip, dedup_key),
        "category": category,
        "severity": severity,
        "timestamp": timestamp or now_iso,
        "source_ip": source_ip,
        "service": service or "unknown",
        "sanitized_evidence": sanitized,
        "detection_rule": detection_rule,
        "explanation": (
            f"{explanation} (Indicator only — requires analyst verification; does not prove a successful compromise.)"
        ),
        "recommended_steps": recommended_steps,
        "status": "New",
        "created_at": now_iso,
        "updated_at": now_iso,
    }


def detect_security_alerts(
    log_entries: List[LogEntry],
    batch_id: Optional[str] = None,
    user_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Scan parsed log entries for cybersecurity threat indicators without creating duplicates."""
    if not log_entries:
        return []

    alerts_by_fp: Dict[str, Dict[str, Any]] = {}

    def _add(alert: Dict[str, Any]) -> None:
        alerts_by_fp.setdefault(alert["fingerprint"], alert)

    # Aggregation buckets for threshold-based rules
    failed_auth_by_ip: Dict[str, List[LogEntry]] = {}
    unauth_by_svc: Dict[str, List[LogEntry]] = {}
    errors_by_ip: Dict[str, List[LogEntry]] = {}

    for entry in log_entries:
        raw = entry.raw_log or entry.message
        lower = raw.lower()
        ip = _extract_ip(raw)
        ts = entry.timestamp or datetime.now(timezone.utc).isoformat()
        svc = entry.service or "unknown"

        # B. SQL Injection Detection
        for pat in _SQLI_PATTERNS:
            if pat.search(raw):
                _add(
                    _build_alert(
                        user_id=user_id,
                        batch_id=batch_id,
                        category="SQL Injection",
                        severity="CRITICAL",
                        timestamp=ts,
                        source_ip=ip,
                        service=svc,
                        evidence=raw,
                        detection_rule="SEC-SQLI-001",
                        explanation=f"Detected suspicious SQL injection pattern ({pat.pattern}) in log for '{svc}'.",
                        recommended_steps=[
                            "Inspect the target endpoint for parameterized/prepared SQL queries.",
                            "Review WAF/API gateway request logs around this timestamp.",
                            "Verify database audit logs for unexpected query errors.",
                        ],
                        dedup_key=raw,
                    )
                )
                break

        # C. Cross-Site Scripting (XSS) Detection
        for pat in _XSS_PATTERNS:
            if pat.search(raw):
                _add(
                    _build_alert(
                        user_id=user_id,
                        batch_id=batch_id,
                        category="Cross-Site Scripting (XSS)",
                        severity="HIGH",
                        timestamp=ts,
                        source_ip=ip,
                        service=svc,
                        evidence=raw,
                        detection_rule="SEC-XSS-001",
                        explanation=f"Detected potential script/XSS payload ({pat.pattern}) in log for '{svc}'.",
                        recommended_steps=[
                            "Verify output encoding and Content-Security-Policy (CSP) headers on affected routes.",
                            "Confirm user inputs are sanitized prior to rendering.",
                        ],
                        dedup_key=raw,
                    )
                )
                break

        # F. Privilege Escalation Indicators
        for pat in _PRIV_ESC_PATTERNS:
            if pat.search(raw):
                _add(
                    _build_alert(
                        user_id=user_id,
                        batch_id=batch_id,
                        category="Privilege Escalation",
                        severity="CRITICAL",
                        timestamp=ts,
                        source_ip=ip,
                        service=svc,
                        evidence=raw,
                        detection_rule="SEC-PRIV-001",
                        explanation=f"Detected privilege/permission change indicator in '{svc}'.",
                        recommended_steps=[
                            "Audit IAM/RBAC role-change history for the referenced account.",
                            "Confirm whether the permission change was part of an approved change ticket.",
                        ],
                        dedup_key=raw,
                    )
                )
                break

        # Track A (Brute Force), D (401/403), E (Suspicious IP)
        if any(kw in lower for kw in _BRUTE_FORCE_KEYWORDS) or entry.metadata.get("http_status") == 401:
            key = ip or svc
            failed_auth_by_ip.setdefault(key, []).append(entry)

        if entry.metadata.get("http_status") in (401, 403) or " 401 " in raw or " 403 " in raw:
            unauth_by_svc.setdefault(svc, []).append(entry)

        if ip and (
            entry.severity in ("ERROR", "CRITICAL", "FATAL")
            or entry.metadata.get("http_status", 0) >= 400
        ):
            errors_by_ip.setdefault(ip, []).append(entry)

    # A. Brute Force Threshold Evaluation
    for key, entries in failed_auth_by_ip.items():
        if len(entries) >= settings.security_brute_force_threshold:
            sample = entries[0]
            ip = _extract_ip(sample.raw_log or sample.message)
            _add(
                _build_alert(
                    user_id=user_id,
                    batch_id=batch_id,
                    category="Brute Force",
                    severity="HIGH",
                    timestamp=entries[-1].timestamp or "",
                    source_ip=ip,
                    service=sample.service,
                    evidence=f"{len(entries)} failed authentication attempts; sample: {sample.raw_log}",
                    detection_rule="SEC-BF-001",
                    explanation=(
                        f"Observed {len(entries)} failed authentication attempts from '{key}' "
                        f"(threshold={settings.security_brute_force_threshold})."
                    ),
                    recommended_steps=[
                        "Check rate-limiting and account lockout policies on authentication endpoints.",
                        "Verify whether source IP belongs to a known automated scanner or legitimate test.",
                    ],
                    dedup_key=f"bf|{key}|{len(entries)}",
                )
            )

    # D. Repeated Unauthorized Access (401 / 403)
    for svc, entries in unauth_by_svc.items():
        if len(entries) >= settings.security_unauth_threshold:
            sample = entries[0]
            ip = _extract_ip(sample.raw_log or sample.message)
            _add(
                _build_alert(
                    user_id=user_id,
                    batch_id=batch_id,
                    category="Unauthorized Access",
                    severity="MEDIUM",
                    timestamp=entries[-1].timestamp or "",
                    source_ip=ip,
                    service=svc,
                    evidence=f"{len(entries)} HTTP 401/403 responses; sample: {sample.raw_log}",
                    detection_rule="SEC-UNAUTH-001",
                    explanation=f"Detected {len(entries)} HTTP 401/403 unauthorized responses on '{svc}'.",
                    recommended_steps=[
                        "Review RBAC/ACL rules for endpoints returning repeated 401/403 responses.",
                        "Check for misconfigured client tokens or probing of restricted admin routes.",
                    ],
                    dedup_key=f"unauth|{svc}|{len(entries)}",
                )
            )

    # E. Suspicious IP Activity
    for ip, entries in errors_by_ip.items():
        if len(entries) >= settings.security_suspicious_ip_threshold:
            sample = entries[0]
            _add(
                _build_alert(
                    user_id=user_id,
                    batch_id=batch_id,
                    category="Suspicious IP Activity",
                    severity="HIGH",
                    timestamp=entries[-1].timestamp or "",
                    source_ip=ip,
                    service=sample.service,
                    evidence=f"{len(entries)} high-error requests from IP {ip}; sample: {sample.raw_log}",
                    detection_rule="SEC-IP-001",
                    explanation=f"Source IP '{ip}' generated {len(entries)} failed/error requests.",
                    recommended_steps=[
                        "Inspect full request path distribution for this source IP in edge/WAF logs.",
                        "Consider temporary rate-limiting at the edge gateway after analyst confirmation.",
                    ],
                    dedup_key=f"ip|{ip}|{len(entries)}",
                )
            )

    return list(alerts_by_fp.values())
