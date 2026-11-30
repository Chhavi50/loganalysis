"""Observability module: Structured JSON logging, OpenTelemetry tracing, and Prometheus metrics."""
from __future__ import annotations

import json
import logging
import threading
import time
from collections import deque
from datetime import datetime, timezone
from typing import Any, Deque, Dict, List, Optional, Tuple

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import ReadableSpan, SpanProcessor, TracerProvider
from opentelemetry.trace import StatusCode
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

from app.config import settings

# ---------------------------------------------------------------------------
# 1. OpenTelemetry Tracing Setup with Recent-Span Ring Buffer
# ---------------------------------------------------------------------------

class RecentSpanProcessor(SpanProcessor):
    """Stores recent finished spans in a bounded thread-safe ring buffer for API/UI inspection."""

    def __init__(self, max_spans: int = 100):
        self._spans: Deque[Dict[str, Any]] = deque(maxlen=max_spans)
        self._lock = threading.Lock()

    def on_start(self, span: Any, parent_context: Any = None) -> None:
        pass

    def on_end(self, span: ReadableSpan) -> None:
        ctx = span.get_span_context()
        duration_ms = 0.0
        if span.start_time is not None and span.end_time is not None:
            duration_ms = round((span.end_time - span.start_time) / 1_000_000.0, 2)

        record = {
            "trace_id": format(ctx.trace_id, "032x") if ctx else "",
            "span_id": format(ctx.span_id, "016x") if ctx else "",
            "parent_span_id": format(span.parent.span_id, "016x") if span.parent else None,
            "name": span.name,
            "status": span.status.status_code.name if span.status else "UNSET",
            "duration_ms": duration_ms,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "attributes": {k: str(v) for k, v in (span.attributes or {}).items()},
        }
        with self._lock:
            self._spans.appendleft(record)

    def get_recent(self, limit: int = 20) -> List[Dict[str, Any]]:
        with self._lock:
            return list(self._spans)[:limit]

    def clear(self) -> None:
        with self._lock:
            self._spans.clear()


_recent_span_processor = RecentSpanProcessor(max_spans=100)
_tracer_initialized = False


def init_tracing() -> TracerProvider:
    """Initialize OpenTelemetry TracerProvider once."""
    global _tracer_initialized
    if not _tracer_initialized:
        resource = Resource.create(
            {
                "service.name": settings.app_name,
                "service.version": settings.app_version,
                "deployment.environment": settings.app_env,
            }
        )
        provider = TracerProvider(resource=resource)
        provider.add_span_processor(_recent_span_processor)
        trace.set_tracer_provider(provider)
        _tracer_initialized = True
    return trace.get_tracer_provider()  # type: ignore[return-value]


def get_tracer(name: str = "ai_devops_agent") -> trace.Tracer:
    init_tracing()
    return trace.get_tracer(name)


def get_current_trace_ids() -> Tuple[Optional[str], Optional[str]]:
    """Return (trace_id, span_id) hex strings for the active OpenTelemetry span, if any."""
    span = trace.get_current_span()
    ctx = span.get_span_context() if span else None
    if ctx and ctx.is_valid:
        return format(ctx.trace_id, "032x"), format(ctx.span_id, "016x")
    return None, None


# ---------------------------------------------------------------------------
# 2. Structured JSON Logging with Trace Correlation
# ---------------------------------------------------------------------------

class JSONLogFormatter(logging.Formatter):
    """Formats log records as single-line structured JSON with OpenTelemetry trace correlation."""

    def format(self, record: logging.LogRecord) -> str:
        trace_id, span_id = get_current_trace_ids()
        payload: Dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if trace_id:
            payload["trace_id"] = trace_id
        if span_id:
            payload["span_id"] = span_id

        extra_fields = getattr(record, "extra_fields", None)
        if isinstance(extra_fields, dict):
            payload.update(extra_fields)

        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)

        return json.dumps(payload, default=str)


def configure_logging(level: int = logging.INFO) -> None:
    """Configure root logger with structured JSON output."""
    root = logging.getLogger()
    root.setLevel(level)

    # Avoid adding duplicate structured handlers on reload
    if any(isinstance(getattr(h, "formatter", None), JSONLogFormatter) for h in root.handlers):
        return

    handler = logging.StreamHandler()
    handler.setFormatter(JSONLogFormatter())
    root.handlers = [handler]


def log_event(logger: logging.Logger, level: int, message: str, **fields: Any) -> None:
    """Emit a structured log record with extra key-value attributes."""
    logger.log(level, message, extra={"extra_fields": fields})


# ---------------------------------------------------------------------------
# 3. Prometheus Metrics & In-Memory Summary Aggregator
# ---------------------------------------------------------------------------

HTTP_REQUESTS_TOTAL = Counter(
    "devops_agent_http_requests_total",
    "Total HTTP requests handled by the API",
    ["method", "path", "status_code"],
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "devops_agent_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "path"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0),
)

AGENT_EXECUTIONS_TOTAL = Counter(
    "devops_agent_executions_total",
    "Total executions per specialized agent",
    ["agent_name", "status"],
)

AGENT_EXECUTION_DURATION_SECONDS = Histogram(
    "devops_agent_execution_duration_seconds",
    "Agent execution time in seconds",
    ["agent_name"],
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 5.0, 15.0),
)

AGENT_FAILURES_TOTAL = Counter(
    "devops_agent_failures_total",
    "Total agent failures by agent name and error type",
    ["agent_name", "error_type"],
)

RETRIES_TOTAL = Counter(
    "devops_agent_retries_total",
    "Total retry attempts across external calls and agent operations",
    ["component", "operation"],
)

LLM_CALLS_TOTAL = Counter(
    "devops_agent_llm_calls_total",
    "Total LLM/fallback analysis invocations",
    ["provider", "outcome"],
)

LOGS_INGESTED_TOTAL = Counter(
    "devops_agent_logs_ingested_total",
    "Total parsed log entries ingested",
)

INCIDENTS_DETECTED_TOTAL = Counter(
    "devops_agent_incidents_detected_total",
    "Total incidents detected by severity",
    ["severity"],
)


class TelemetryAggregator:
    """Maintains lightweight in-memory stats for fast JSON serialization to the dashboard."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._started_at = time.time()
        self._total_requests = 0
        self._error_requests = 0
        self._latencies_ms: Deque[float] = deque(maxlen=500)
        self._endpoint_stats: Dict[str, Dict[str, Any]] = {}
        self._agent_stats: Dict[str, Dict[str, Any]] = {}
        self._total_agent_failures = 0
        self._total_retries = 0
        self._llm_stats: Dict[str, int] = {"calls": 0, "failures": 0, "fallbacks": 0}

    def record_http_request(self, method: str, path: str, status_code: int, duration_ms: float) -> None:
        HTTP_REQUESTS_TOTAL.labels(method=method, path=path, status_code=str(status_code)).inc()
        HTTP_REQUEST_DURATION_SECONDS.labels(method=method, path=path).observe(duration_ms / 1000.0)

        with self._lock:
            self._total_requests += 1
            if status_code >= 400:
                self._error_requests += 1
            self._latencies_ms.append(duration_ms)

            key = f"{method} {path}"
            ep = self._endpoint_stats.setdefault(
                key, {"count": 0, "errors": 0, "total_ms": 0.0, "max_ms": 0.0}
            )
            ep["count"] += 1
            if status_code >= 400:
                ep["errors"] += 1
            ep["total_ms"] += duration_ms
            ep["max_ms"] = max(ep["max_ms"], duration_ms)

    def record_agent_execution(
        self, agent_name: str, status: str, duration_ms: float, error_type: Optional[str] = None
    ) -> None:
        AGENT_EXECUTIONS_TOTAL.labels(agent_name=agent_name, status=status).inc()
        AGENT_EXECUTION_DURATION_SECONDS.labels(agent_name=agent_name).observe(duration_ms / 1000.0)
        if status == "FAILED":
            AGENT_FAILURES_TOTAL.labels(
                agent_name=agent_name, error_type=error_type or "Exception"
            ).inc()

        with self._lock:
            if status == "FAILED":
                self._total_agent_failures += 1
            ag = self._agent_stats.setdefault(
                agent_name,
                {"executions": 0, "successes": 0, "failures": 0, "total_ms": 0.0, "last_ms": 0.0},
            )
            ag["executions"] += 1
            if status == "SUCCESS":
                ag["successes"] += 1
            else:
                ag["failures"] += 1
            ag["total_ms"] += duration_ms
            ag["last_ms"] = round(duration_ms, 2)

    def record_retry(self, component: str, operation: str) -> None:
        RETRIES_TOTAL.labels(component=component, operation=operation).inc()
        with self._lock:
            self._total_retries += 1

    def record_llm_call(self, provider: str, outcome: str) -> None:
        LLM_CALLS_TOTAL.labels(provider=provider, outcome=outcome).inc()
        with self._lock:
            self._llm_stats["calls"] += 1
            if outcome == "error":
                self._llm_stats["failures"] += 1
            elif outcome == "fallback":
                self._llm_stats["fallbacks"] += 1

    def record_ingestion(self, log_count: int, incidents: List[Any]) -> None:
        if log_count > 0:
            LOGS_INGESTED_TOTAL.inc(log_count)
        for inc in incidents:
            sev = str(getattr(inc, "severity", "MEDIUM"))
            INCIDENTS_DETECTED_TOTAL.labels(severity=sev).inc()

    def get_snapshot(self) -> Dict[str, Any]:
        with self._lock:
            latencies = sorted(self._latencies_ms)
            avg_ms = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
            p95_idx = int(len(latencies) * 0.95) - 1 if latencies else 0
            p95_ms = round(latencies[max(0, p95_idx)], 2) if latencies else 0.0

            endpoints = [
                {
                    "endpoint": ep_key,
                    "count": data["count"],
                    "errors": data["errors"],
                    "avg_ms": round(data["total_ms"] / data["count"], 2) if data["count"] else 0.0,
                    "max_ms": round(data["max_ms"], 2),
                }
                for ep_key, data in sorted(
                    self._endpoint_stats.items(), key=lambda x: x[1]["count"], reverse=True
                )
            ][:10]

            agents = [
                {
                    "agent_name": name,
                    "executions": data["executions"],
                    "successes": data["successes"],
                    "failures": data["failures"],
                    "avg_ms": round(data["total_ms"] / data["executions"], 2)
                    if data["executions"]
                    else 0.0,
                    "last_ms": data["last_ms"],
                }
                for name, data in self._agent_stats.items()
            ]

            return {
                "uptime_seconds": round(time.time() - self._started_at, 1),
                "api_metrics": {
                    "total_requests": self._total_requests,
                    "error_requests": self._error_requests,
                    "avg_latency_ms": avg_ms,
                    "p95_latency_ms": p95_ms,
                    "endpoints": endpoints,
                },
                "agent_metrics": agents,
                "counters": {
                    "total_agent_failures": self._total_agent_failures,
                    "total_retries": self._total_retries,
                    "llm_calls": self._llm_stats["calls"],
                    "llm_failures": self._llm_stats["failures"],
                    "llm_fallbacks": self._llm_stats["fallbacks"],
                },
                "recent_traces": _recent_span_processor.get_recent(15),
                "prometheus_endpoint": "/metrics",
            }


telemetry = TelemetryAggregator()


def render_prometheus_metrics() -> Tuple[bytes, str]:
    """Return Prometheus exposition payload and content type."""
    return generate_latest(), CONTENT_TYPE_LATEST


__all__ = [
    "StatusCode",
    "configure_logging",
    "get_current_trace_ids",
    "get_tracer",
    "init_tracing",
    "log_event",
    "render_prometheus_metrics",
    "telemetry",
]
