"""Log parsing service supporting multiple formats and multiline tracebacks."""
import re
import uuid
from typing import List, Tuple, Dict, Any, Optional
from datetime import datetime, timezone
from app.models.schemas import LogEntry, LogLevel

# Regex patterns for timestamp extraction
TIMESTAMP_PATTERNS = [
    # ISO 8601: 2026-10-19T14:00:01.120Z or 2026-10-19 14:00:01
    re.compile(r'(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)'),
    # Syslog: Oct 19 14:00:01
    re.compile(r'([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})'),
    # Brackets: [2026-10-19 14:00:01]
    re.compile(r'\[(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?)\]')
]

SEVERITY_PATTERN = re.compile(r'\b(CRITICAL|FATAL|ERROR|WARN(?:ING)?|INFO|DEBUG)\b', re.IGNORECASE)
SERVICE_PATTERN = re.compile(r'\[([a-zA-Z0-9_-]+(?:-service|-gateway|-worker|-app|db)?)\]')
HTTP_STATUS_PATTERN = re.compile(r'\b(?:HTTP\s+)?([45]\d{2})\b')

def has_timestamp_header(line: str) -> bool:
    """Check if line starts with or contains a timestamp header."""
    for pattern in TIMESTAMP_PATTERNS:
        if pattern.search(line[:35]):
            return True
    return False

def parse_log_line(line: str, line_number: int) -> Tuple[Optional[str], LogLevel, str, str, Dict[str, Any]]:
    """Parse a single log line into normalized components."""
    clean_line = line.strip()
    if not clean_line:
        return None, LogLevel.UNKNOWN, "unknown", "", {}

    # Extract Timestamp
    extracted_timestamp = None
    for pattern in TIMESTAMP_PATTERNS:
        match = pattern.search(clean_line)
        if match:
            extracted_timestamp = match.group(1)
            break

    # Extract Severity
    severity = LogLevel.UNKNOWN
    sev_match = SEVERITY_PATTERN.search(clean_line)
    if sev_match:
        sev_str = sev_match.group(1).upper()
        if sev_str in ("WARN", "WARNING"):
            severity = LogLevel.WARN
        elif sev_str == "FATAL":
            severity = LogLevel.FATAL
        elif sev_str == "CRITICAL":
            severity = LogLevel.CRITICAL
        elif sev_str == "ERROR":
            severity = LogLevel.ERROR
        elif sev_str == "INFO":
            severity = LogLevel.INFO
        elif sev_str == "DEBUG":
            severity = LogLevel.DEBUG

    # Extract Service Name
    service = "unknown"
    svc_matches = SERVICE_PATTERN.findall(clean_line)
    if svc_matches:
        for s in svc_matches:
            if not any(token in s.upper() for token in ["INFO", "ERROR", "WARN", "DEBUG", "CRITICAL", "FATAL", "UTC"]):
                service = s
                break

    # Metadata extraction
    metadata: Dict[str, Any] = {}
    http_match = HTTP_STATUS_PATTERN.search(clean_line)
    if http_match:
        status_code = int(http_match.group(1))
        metadata["http_status"] = status_code
        if status_code >= 500 and severity in (LogLevel.UNKNOWN, LogLevel.INFO):
            severity = LogLevel.ERROR

    # Common exception detection
    exc_match = re.search(r'([A-Za-z0-9_]+(?:Error|Exception)):', clean_line)
    if exc_match:
        metadata["exception_type"] = exc_match.group(1)
        if severity in (LogLevel.UNKNOWN, LogLevel.INFO):
            severity = LogLevel.ERROR

    message = clean_line
    return extracted_timestamp, severity, service, message, metadata

def parse_log_text(raw_text: str, batch_id: Optional[str] = None) -> List[LogEntry]:
    """
    Parse full raw log text into a structured list of LogEntry items.
    Groups multiline tracebacks and exceptions with the parent log entry.
    Handles malformed lines without crashing.
    """
    if not raw_text:
        return []

    lines = raw_text.splitlines()
    entries: List[LogEntry] = []
    current_entry: Optional[Dict[str, Any]] = None
    in_multiline = False

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped:
            continue

        # Check if line indicates a new log entry (starts with timestamp)
        is_new_entry = has_timestamp_header(line)

        # Traceback indicators
        is_traceback_start = (
            stripped.startswith("Traceback (most recent call last):") or 
            stripped.startswith("Caused by:")
        )

        if is_traceback_start:
            in_multiline = True

        # If we have an active entry and this line is NOT a new entry with a timestamp
        if current_entry is not None and (in_multiline or not is_new_entry):
            current_entry["raw_log"] += "\n" + line
            current_entry["message"] += " " + stripped
            
            # Check for exception type in traceback continuation
            exc_match = re.search(r'([A-Za-z0-9_]+(?:Error|Exception)):', stripped)
            if exc_match:
                current_entry["metadata"]["exception_type"] = exc_match.group(1)
                in_multiline = False  # End of traceback reached
            
            if current_entry["severity"] in (LogLevel.INFO, LogLevel.UNKNOWN):
                current_entry["severity"] = LogLevel.ERROR
            continue

        # Otherwise finalize current entry if exists
        if current_entry is not None:
            entries.append(LogEntry(**current_entry))
            current_entry = None
            in_multiline = False

        # Parse new line
        now_ts = datetime.now(timezone.utc).isoformat()
        try:
            timestamp, severity, service, message, metadata = parse_log_line(line, idx)
            current_entry = {
                "id": f"log_{uuid.uuid4().hex[:12]}",
                "timestamp": timestamp or now_ts,
                "severity": severity,
                "service": service,
                "message": message,
                "raw_log": line,
                "line_number": idx,
                "metadata": metadata
            }
        except Exception:
            # Fallback for unexpected malformed lines - NEVER crash!
            current_entry = {
                "id": f"log_{uuid.uuid4().hex[:12]}",
                "timestamp": now_ts,
                "severity": LogLevel.UNKNOWN,
                "service": "unknown",
                "message": line,
                "raw_log": line,
                "line_number": idx,
                "metadata": {"malformed": True}
            }

    if current_entry is not None:
        entries.append(LogEntry(**current_entry))

    return entries
