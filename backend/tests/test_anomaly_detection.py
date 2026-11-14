"""Tests for Anomaly Detection Agent."""
import pytest
from app.agents.anomaly_detection import AnomalyDetectionAgent
from app.services.log_parser import parse_log_text
from app.models.schemas import SeverityLevel, DetectionMethod

@pytest.mark.asyncio
async def test_detect_database_timeout_incident():
    log_content = """2026-10-19T14:01:42.502Z [ERROR] [order-service] Database query failed: psycopg2.OperationalError: Connection to database host timed out
2026-10-19T14:01:43.100Z [ERROR] [order-service] Failed to persist checkout status: Database timeout
2026-10-19T14:01:45.220Z [ERROR] [order-service] HTTP 500 InternalServerError - Endpoint: POST /api/v1/orders/checkout
2026-10-19T14:01:48.010Z [CRITICAL] [order-service] Persistent database connectivity loss detected. Circuit breaker TRIPPED."""

    entries = parse_log_text(log_content)
    agent = AnomalyDetectionAgent()
    state = {"log_entries": entries, "batch_id": "test_batch"}
    
    result = await agent.execute(state)
    assert len(result["incidents"]) == 1
    
    inc = result["incidents"][0]
    assert inc.service == "order-service"
    assert inc.severity == SeverityLevel.CRITICAL
    assert "Database Connection Timeout" in inc.title
    assert inc.error_count == 4
    # Ensure ML score is explicitly None (rule-based heuristic)
    assert inc.ml_anomaly_score is None
    assert "Rule-based" in inc.ml_model_used

@pytest.mark.asyncio
async def test_detect_pool_exhaustion_incident():
    log_content = """2026-10-19T15:10:12.781Z [ERROR] [payment-gateway] PoolExhaustedError: Timeout waiting for free connection from pool after 5000ms. Max connections: 20
2026-10-19T15:10:14.050Z [ERROR] [payment-gateway] HTTP 503 ServiceUnavailable - Payment charge processing aborted
2026-10-19T15:10:19.412Z [CRITICAL] [payment-gateway] Connection pool starvation causing cascading transaction drops."""

    entries = parse_log_text(log_content)
    agent = AnomalyDetectionAgent()
    state = {"log_entries": entries, "batch_id": "test_batch"}
    
    result = await agent.execute(state)
    assert len(result["incidents"]) == 1
    inc = result["incidents"][0]
    assert "Connection Pool Exhaustion" in inc.title
    assert inc.severity == SeverityLevel.CRITICAL

@pytest.mark.asyncio
async def test_normal_logs_produce_zero_incidents():
    normal_logs = """2026-10-19T10:00:00Z [INFO] [api-gateway] Request received: GET /health
2026-10-19T10:00:01Z [INFO] [api-gateway] 200 OK - Response time: 2ms
2026-10-19T10:00:02Z [DEBUG] [api-gateway] Session token verified"""

    entries = parse_log_text(normal_logs)
    agent = AnomalyDetectionAgent()
    state = {"log_entries": entries, "batch_id": "test_batch"}
    
    result = await agent.execute(state)
    assert len(result["incidents"]) == 0
