"""Solution Generation Agent."""
from typing import Dict, Any, List
import uuid
from app.agents.base import BaseAgent
from app.models.schemas import ProposedFix, FixCategory
from app.security import sanitize_remediation_items

class SolutionGenerationAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            name="Solution Generation Agent",
            description="Generates actionable, safe, proposed remediations categorized into immediate mitigations, config updates, and code patches."
        )

    async def process(self, state: Dict[str, Any]) -> Dict[str, Any]:
        raw_analysis = state.get("raw_analysis_result", {})
        raw_fixes = raw_analysis.get("proposed_fixes", [])

        structured_fixes: List[ProposedFix] = []

        for idx, fix in enumerate(raw_fixes, start=1):
            category_str = fix.get("category", "IMMEDIATE_MITIGATION")
            try:
                category = FixCategory(category_str)
            except ValueError:
                category = FixCategory.IMMEDIATE_MITIGATION

            safe_actions, flagged = sanitize_remediation_items(fix.get("action_items", []))
            safe_verifications, ver_flagged = sanitize_remediation_items(fix.get("verification_steps", []))
            status_label = (
                "Proposed Fix (Safety Review & Verification Required)"
                if (flagged or ver_flagged)
                else "Proposed Fix (Requires Verification)"
            )

            structured_fixes.append(ProposedFix(
                id=f"fix_{uuid.uuid4().hex[:8]}",
                category=category,
                title=fix.get("title", f"Remediation Step {idx}"),
                description=fix.get("description", ""),
                rationale=fix.get("rationale", "Mitigates recurrence of root cause signature."),
                action_items=safe_actions,
                code_diff=fix.get("code_diff"),
                config_snippet=fix.get("config_snippet"),
                verification_steps=safe_verifications,
                status_label=status_label,
                requires_human_approval=True
            ))

        state["proposed_fixes"] = structured_fixes
        state["next_debugging_steps"] = raw_analysis.get("next_debugging_steps", [
            "Check real-time application metrics in monitoring dashboard",
            "Review deployment and release log history for recent changes"
        ])

        return state
