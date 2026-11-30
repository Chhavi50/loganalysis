"""Code Context Agent."""
from typing import Dict, Any, List
import re
from app.agents.base import BaseAgent
from app.models.schemas import AgentHandoffSummary, CodeContextResult, Incident
from app.services.code_search import search_codebase_for_keywords

class CodeContextAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Code Context Agent",
            description="Searches connected codebase for relevant source snippets related to incident signatures."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        incident_data = state.get("incident")
        
        # Extract meaningful keywords from incident title, service, and evidence logs
        search_terms = set()
        if incident_data:
            if isinstance(incident_data, dict):
                incident = Incident(**incident_data)
            else:
                incident = incident_data
                
            # Add service name tokens
            for token in incident.service.replace("-", " ").split():
                if len(token) > 3:
                    search_terms.add(token)

            # Add terms from title
            for token in re.findall(r'[A-Za-z0-9_]{3,}', incident.title):
                if token.lower() not in ("error", "failed", "failure", "surge", "detected", "cascade"):
                    search_terms.add(token.lower())

            # Add exception names or specific error terms from logs
            for log in incident.evidence_logs:
                if log.metadata.get("exception_type"):
                    search_terms.add(log.metadata["exception_type"].lower())
                
                # Check for specific technical terms
                for kw in ["pool", "timeout", "jwt", "token", "keystore", "memory", "connection", "psycopg2", "rsa"]:
                    if kw in log.message.lower():
                        search_terms.add(kw)

        result: CodeContextResult = search_codebase_for_keywords(list(search_terms))

        state["code_context"] = result
        state["code_context_available"] = result.available

        # Also format text snippet for downstream LLM prompts if needed
        if result.available and result.items:
            snippets_text = []
            for item in result.items:
                snippets_text.append(
                    f"File: {item.file_path} (Lines {item.line_start}-{item.line_end})\n"
                    f"Relevance: {item.relevance_reason}\n"
                    f"```\n{item.code_snippet}\n```"
                )
            state["code_context_text"] = "\n\n".join(snippets_text)
        else:
            state["code_context_text"] = None

        handoffs = state.setdefault("handoffs", [])
        handoffs.append(
            AgentHandoffSummary(
                from_agent=self.name,
                to_agent="Root Cause Analysis Agent",
                extracted_signals={
                    "code_context_available": result.available,
                    "matched_files": [item.file_path for item in result.items],
                    "keywords_used": result.search_keywords_used,
                },
            ).model_dump()
        )

        return state
