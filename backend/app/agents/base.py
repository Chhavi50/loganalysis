"""Base Agent definition for Multi-Agent DevOps system."""
from abc import ABC, abstractmethod
from typing import Dict, Any
import logging
import time
from app.models.schemas import AgentTrace
from app.observability import StatusCode, get_tracer, log_event, telemetry

logger = logging.getLogger("app.agents")
tracer = get_tracer("app.agents")


class BaseAgent(ABC):
    def __init__(self, name: str, description: str):
        self.name = name
        self.description = description

    async def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Wrapper that records execution time, OpenTelemetry span, Prometheus metrics, structured logs, and trace."""
        start_time = time.perf_counter()
        trace_status = "SUCCESS"
        trace_message = f"{self.name} completed successfully."
        error_type = None

        with tracer.start_as_current_span(f"agent.{self.name}") as span:
            span.set_attribute("agent.name", self.name)
            try:
                state = await self.process(state)
                span.set_status(StatusCode.OK)
            except Exception as e:
                trace_status = "FAILED"
                error_type = type(e).__name__
                trace_message = f"Error in {self.name}: {str(e)}"
                span.set_status(StatusCode.ERROR, str(e))
                span.record_exception(e)
                if "errors" not in state:
                    state["errors"] = []
                state["errors"].append(trace_message)

            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            span.set_attribute("agent.status", trace_status)
            span.set_attribute("agent.duration_ms", elapsed_ms)

        telemetry.record_agent_execution(
            agent_name=self.name,
            status=trace_status,
            duration_ms=elapsed_ms,
            error_type=error_type,
        )
        log_event(
            logger,
            logging.INFO if trace_status == "SUCCESS" else logging.ERROR,
            "Agent execution finished",
            agent_name=self.name,
            status=trace_status,
            duration_ms=elapsed_ms,
            error_type=error_type,
        )

        trace = AgentTrace(
            agent_name=self.name,
            status=trace_status,
            execution_time_ms=elapsed_ms,
            message=trace_message,
            timestamp=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        )

        if "traces" not in state:
            state["traces"] = []
        state["traces"].append(trace)

        return state

    @abstractmethod
    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Subclass agent business logic."""
        pass
