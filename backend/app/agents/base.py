"""Base Agent definition for Multi-Agent DevOps system."""
from abc import ABC, abstractmethod
from typing import Dict, Any
import time
from app.models.schemas import AgentTrace

class BaseAgent(ABC):
    def __init__(self, name: str, description: str):
        self.name = name
        self.description = description

    async def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Wrapper that records execution time, trace, and handles errors gracefully."""
        start_time = time.time()
        trace_status = "SUCCESS"
        trace_message = f"{self.name} completed successfully."
        
        try:
            state = await self.process(state)
        except Exception as e:
            trace_status = "FAILED"
            trace_message = f"Error in {self.name}: {str(e)}"
            if "errors" not in state:
                state["errors"] = []
            state["errors"].append(trace_message)
            
        elapsed_ms = round((time.time() - start_time) * 1000, 2)
        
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
