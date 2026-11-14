"""Log Ingestion Agent."""
from typing import Dict, Any, List
import uuid
from app.agents.base import BaseAgent
from app.services.log_parser import parse_log_text
from app.models.schemas import LogEntry
from app.config import settings

class LogIngestionAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Log Ingestion Agent",
            description="Validates, parses, normalizes, and groups raw multiline logs into structured internal schemas."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        raw_text = state.get("raw_log_content", "")
        file_name = state.get("file_name", "uploaded_log.log")
        file_size_bytes = state.get("file_size_bytes", len(raw_text.encode("utf-8")))

        # Validation: File size
        if file_size_bytes > settings.max_upload_size_bytes:
            raise ValueError(f"Uploaded file exceeds maximum allowed size of {settings.max_upload_size_bytes // (1024*1024)}MB.")

        # Validation: Allowed extension check (if file_name is present)
        if file_name and not any(file_name.lower().endswith(ext) for ext in settings.allowed_extensions):
            raise ValueError(f"Unsupported file type for '{file_name}'. Allowed extensions: {', '.join(settings.allowed_extensions)}")

        # Parse logs
        batch_id = state.get("batch_id") or f"batch_{uuid.uuid4().hex[:8]}"
        entries: List[LogEntry] = parse_log_text(raw_text, batch_id=batch_id)

        # Update state
        state["batch_id"] = batch_id
        state["file_name"] = file_name
        state["log_entries"] = entries
        state["total_lines"] = len(raw_text.splitlines())
        state["parsed_logs_count"] = len(entries)
        
        # Ingestion metrics
        state["ingestion_summary"] = {
            "batch_id": batch_id,
            "file_name": file_name,
            "parsed_logs_count": len(entries),
            "total_lines": state["total_lines"]
        }

        return state
