"""Tests for Log Ingestion Agent and log parser."""
import pytest
from app.services.log_parser import parse_log_text, parse_log_line
from app.agents.log_ingestion import LogIngestionAgent
from app.models.schemas import LogLevel

def test_parse_normal_log_line():
    line = "2026-10-19T14:00:01.120Z [INFO] [order-service] Initializing database connection pool"
    ts, sev, svc, msg, meta = parse_log_line(line, 1)
    
    assert ts == "2026-10-19T14:00:01.120Z"
    assert sev == LogLevel.INFO
    assert svc == "order-service"
    assert "Initializing database connection pool" in msg

def test_parse_http_500_and_exception():
    line = "2026-10-19T14:01:45.220Z [ERROR] [order-service] HTTP 500 InternalServerError - Database timeout"
    ts, sev, svc, msg, meta = parse_log_line(line, 2)
    
    assert sev == LogLevel.ERROR
    assert meta.get("http_status") == 500

def test_handle_malformed_logs_without_crashing():
    malformed_content = """
    random text with no structure at all
    ???!!!### 999
    === CORRUPT LINE ==
    """
    entries = parse_log_text(malformed_content)
    assert len(entries) > 0
    for e in entries:
        assert e.id is not None
        assert e.raw_log is not None

def test_multiline_traceback_grouping():
    raw_traceback = """2026-10-19T14:01:42.502Z [ERROR] [order-service] Database query failed: psycopg2.OperationalError
Traceback (most recent call last):
  File "/app/services/database.py", line 48, in execute_query
    cursor = conn.cursor()
psycopg2.OperationalError: Connection to database host timed out
2026-10-19T14:01:45.000Z [INFO] [order-service] Resuming normal operations"""

    entries = parse_log_text(raw_traceback)
    assert len(entries) == 2
    
    # First entry should retain the multiline traceback in its raw_log
    error_entry = entries[0]
    assert error_entry.severity == LogLevel.ERROR
    assert "Traceback (most recent call last):" in error_entry.raw_log
    assert "psycopg2.OperationalError" in error_entry.raw_log

@pytest.mark.asyncio
async def test_log_ingestion_agent_validation():
    agent = LogIngestionAgent()
    
    # Valid execution
    state = {
        "raw_log_content": "2026-10-19T10:00:00Z [INFO] [test-svc] Hello world",
        "file_name": "app.log"
    }
    result_state = await agent.execute(state)
    assert "log_entries" in result_state
    assert len(result_state["log_entries"]) == 1
    assert result_state["traces"][0].status == "SUCCESS"

    # Unsupported extension rejection
    bad_state = {
        "raw_log_content": "some text",
        "file_name": "malicious.exe"
    }
    failed_result = await agent.execute(bad_state)
    assert failed_result["traces"][-1].status == "FAILED"
    assert "Unsupported file type" in failed_result["errors"][-1]
