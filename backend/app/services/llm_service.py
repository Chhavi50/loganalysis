"""LLM Integration Service with transparent deterministic fallback logic."""
import json
import logging
from typing import Dict, Any, List, Optional
import httpx
from app.config import settings
from app.models.schemas import Hypothesis, ProposedFix, FixCategory
from app.observability import StatusCode, get_tracer, log_event, telemetry

logger = logging.getLogger(__name__)
tracer = get_tracer("app.services.llm")

class LLMService:
    def __init__(self):
        self.provider = settings.llm_provider
        self.gemini_key = settings.gemini_api_key
        self.openai_key = settings.openai_api_key

    @property
    def is_llm_configured(self) -> bool:
        if self.provider == "gemini" and self.gemini_key:
            return True
        if self.provider == "openai" and self.openai_key:
            return True
        return False

    async def analyze_incident(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Execute root cause analysis and fix generation.
        Uses external LLM if configured (with bounded retry); otherwise invokes transparent deterministic fallback logic.
        """
        if self.is_llm_configured:
            max_attempts = 2
            with tracer.start_as_current_span("llm.analyze_incident") as span:
                span.set_attribute("llm.provider", self.provider)
                for attempt in range(1, max_attempts + 1):
                    try:
                        if self.provider == "gemini":
                            result = await self._call_gemini(incident_title, service, severity, evidence_logs, code_context)
                        elif self.provider == "openai":
                            result = await self._call_openai(incident_title, service, severity, evidence_logs, code_context)
                        else:
                            break
                        telemetry.record_llm_call(self.provider, "success")
                        span.set_status(StatusCode.OK)
                        return result
                    except Exception as e:
                        telemetry.record_llm_call(self.provider, "error")
                        safe_err = str(e)
                        for secret in (self.gemini_key, self.openai_key):
                            if secret:
                                safe_err = safe_err.replace(secret, "[REDACTED]")
                        if attempt < max_attempts:
                            telemetry.record_retry("llm_service", self.provider)
                            log_event(
                                logger,
                                logging.WARNING,
                                "LLM invocation failed; retrying",
                                provider=self.provider,
                                attempt=attempt,
                                error=safe_err,
                            )
                        else:
                            span.set_status(StatusCode.ERROR, safe_err)
                            log_event(
                                logger,
                                logging.WARNING,
                                "External LLM invocation failed after retries; falling back to deterministic heuristics",
                                provider=self.provider,
                                error=safe_err,
                            )

        # Fallback deterministic analysis
        telemetry.record_llm_call("fallback_deterministic", "fallback")
        return self._generate_fallback_analysis(incident_title, service, severity, evidence_logs, code_context)

    def _build_analysis_prompt(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str]
    ) -> str:
        """Build a unified, evidence-grounded prompt with explicit JSON schema for Gemini & OpenAI."""
        return f"""You are an expert Site Reliability Engineer (SRE) and DevOps AI agent.
Analyze the following production incident strictly using the provided log evidence and code context.
NEVER fabricate file paths, line numbers, or metrics that are not present in the input.
Clearly separate verified observations ("verified_evidence") from inferred hypotheses ("assumptions").

Incident Title: {incident_title}
Service: {service}
Severity: {severity}

Log Evidence:
{chr(10).join(evidence_logs[:15])}

Code Context Excerpts:
{code_context or "No relevant code context available"}

Respond ONLY with valid JSON matching this schema exactly (no markdown fences):
{{
  "analysis_mode": "llm",
  "hypotheses": [
    {{
      "rank": 1,
      "title": "Short primary root cause title",
      "description": "Detailed explanation grounded in the logs",
      "supporting_evidence": ["Direct observation 1", "Direct observation 2"],
      "verified_evidence": ["Exact log line or code snippet observed"],
      "assumptions": ["Unverified assumption that requires telemetry confirmation"],
      "missing_information": ["Specific metric or trace needed to confirm"],
      "confidence_score": 0.85,
      "confidence_basis": "Transparent explanation of score",
      "confidence_factors": {{"signature_match": true, "code_context_matched": true}}
    }}
  ],
  "proposed_fixes": [
    {{
      "category": "IMMEDIATE_MITIGATION",
      "title": "Fix title",
      "description": "Explanation",
      "rationale": "Why this helps",
      "action_items": ["Step 1", "Step 2"],
      "code_diff": null,
      "config_snippet": null,
      "verification_steps": ["Verify step"]
    }}
  ],
  "next_debugging_steps": ["Step 1", "Step 2"]
}}"""

    async def _call_gemini(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str]
    ) -> Dict[str, Any]:
        """Call Google Gemini REST API using header-based authentication."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent"
        headers = {
            "x-goog-api-key": self.gemini_key,
            "Content-Type": "application/json",
        }
        prompt = self._build_analysis_prompt(incident_title, service, severity, evidence_logs, code_context)
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw_text)
            parsed["analysis_mode"] = "gemini"
            return parsed

    async def _call_openai(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str]
    ) -> Dict[str, Any]:
        """Call OpenAI Chat Completions API."""
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.openai_key}",
            "Content-Type": "application/json"
        }
        prompt = self._build_analysis_prompt(incident_title, service, severity, evidence_logs, code_context)
        payload = {
            "model": settings.openai_model,
            "messages": [{"role": "user", "content": prompt}],
            "response_format": {"type": "json_object"},
            "temperature": 0.2
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            parsed["analysis_mode"] = "openai"
            return parsed

    def _compute_confidence(
        self, base: float, evidence_count: int, has_code_context: bool, has_traceback: bool
    ) -> tuple[float, Dict[str, Any], str]:
        """Compute transparent heuristic confidence score with explicit factor breakdown."""
        count_bonus = min(0.06, max(0, evidence_count - 1) * 0.02)
        code_bonus = 0.05 if has_code_context else 0.0
        tb_bonus = 0.03 if has_traceback else 0.0
        score = round(min(0.95, base + count_bonus + code_bonus + tb_bonus), 2)
        factors = {
            "base_signature_score": base,
            "evidence_volume_bonus": round(count_bonus, 2),
            "code_context_bonus": code_bonus,
            "traceback_bonus": tb_bonus,
            "evidence_count": evidence_count,
        }
        basis = (
            f"Base signature match ({base:.2f}) + evidence volume (+{count_bonus:.2f})"
            + (f" + code context match (+{code_bonus:.2f})" if code_bonus else "")
            + (f" + traceback (+{tb_bonus:.2f})" if tb_bonus else "")
        )
        return score, factors, basis

    def _generate_fallback_analysis(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Evidence-grounded deterministic fallback analysis.
        Quotes actual log lines as verified_evidence, separates assumptions, and ranks multiple hypotheses.
        """
        combined_text = (incident_title + " " + " ".join(evidence_logs)).lower()
        verified_snippets = [line[:220] for line in evidence_logs[:4] if line.strip()]
        has_code = bool(code_context and "File:" in code_context)
        has_traceback = "traceback" in combined_text or "error:" in combined_text
        ev_count = len(evidence_logs)

        hypotheses: List[Dict[str, Any]] = []
        proposed_fixes: List[Dict[str, Any]] = []
        next_steps: List[str] = []

        # Case 1: Pool Exhaustion
        if "pool" in combined_text or "poolexhausted" in combined_text or "queuepool" in combined_text:
            score1, factors1, basis1 = self._compute_confidence(0.78, ev_count, has_code, has_traceback)
            hypotheses.append({
                "rank": 1,
                "title": "Database Connection Pool Starvation",
                "description": (
                    f"Service '{service}' exhausted its database connection pool, causing acquisition timeouts "
                    f"across {ev_count} observed error log(s)."
                ),
                "supporting_evidence": verified_snippets,
                "verified_evidence": verified_snippets,
                "assumptions": [
                    "Assumes either a sudden concurrency spike or unclosed DB connections/cursors holding pool slots.",
                    "Assumes database server itself is reachable unless timeout errors are also present."
                ],
                "missing_information": [
                    "Active vs idle connection count (pg_stat_activity / pool metrics)",
                    "Recent traffic RPS delta prior to incident"
                ],
                "confidence_score": score1,
                "confidence_basis": basis1,
                "confidence_factors": factors1
            })
            hypotheses.append({
                "rank": 2,
                "title": "Slow Downstream Queries Holding Pool Connections",
                "description": "Long-running or locked SQL queries may be delaying connection return to the pool.",
                "supporting_evidence": verified_snippets[:2],
                "verified_evidence": verified_snippets[:2],
                "assumptions": [
                    "Assumes query execution latency increased due to table locks or missing indexes."
                ],
                "missing_information": ["Database slow query log and lock wait metrics"],
                "confidence_score": round(max(0.45, score1 - 0.18), 2),
                "confidence_basis": "Secondary contributing cause derived from pool wait symptoms",
                "confidence_factors": {"secondary_hypothesis": True, "parent_score": score1}
            })
            proposed_fixes.append({
                "category": "CONFIGURATION_CHANGE",
                "title": "Increase Connection Pool Capacity & Tune Pool Timeouts",
                "description": "Increase max pool connections and configure pool_recycle to handle burst concurrency safely.",
                "rationale": "Provides headroom for traffic spikes while preventing stale connection buildup.",
                "action_items": [
                    "Review current DB_MAX_CONNECTIONS vs database max_connections limit",
                    "Configure pool_recycle=1800 and a bounded pool timeout",
                    "Roll out configuration change to staging before production"
                ],
                "config_snippet": "DB_MAX_CONNECTIONS=50\nDB_POOL_TIMEOUT_SECONDS=10.0\nDB_POOL_RECYCLE=1800",
                "verification_steps": [
                    "Run concurrency load test in staging",
                    "Confirm zero PoolExhaustedError entries under peak load"
                ]
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Enforce Context Manager for Database Connection Release",
                "description": "Ensure every DB connection acquisition uses a context manager ('with pool.connection() as conn:') so exceptions never leak connections.",
                "rationale": "Guarantees connections return to the pool in finally blocks.",
                "action_items": [
                    "Audit database connection call sites for manual getconn()/putconn()",
                    "Wrap connection usage in context managers"
                ],
                "code_diff": "--- a/services/database.py\n+++ b/services/database.py\n@@ -30,3 +30,6 @@\n- conn = self.pool.getconn()\n- return cursor.fetchall()\n+ with self.pool.connection() as conn:\n+     with conn.cursor() as cursor:\n+         return cursor.fetchall()",
                "verification_steps": [
                    "Run unit tests simulating query exceptions",
                    "Verify active pool count returns to baseline after errors"
                ]
            })
            next_steps.extend([
                "Inspect PostgreSQL pg_stat_activity for idle-in-transaction sessions",
                "Verify DB server max_connections headroom before raising app pool size"
            ])

        # Case 2: Database Timeout / Connection Refused
        elif "timeout" in combined_text or "operationalerror" in combined_text:
            score1, factors1, basis1 = self._compute_confidence(0.76, ev_count, has_code, has_traceback)
            hypotheses.append({
                "rank": 1,
                "title": "Database Connectivity Timeout or Primary Host Unreachable",
                "description": f"Service '{service}' experienced connection/query timeouts across {ev_count} error log(s).",
                "supporting_evidence": verified_snippets,
                "verified_evidence": verified_snippets,
                "assumptions": [
                    "Assumes network partition, DNS/security-group issue, or overloaded primary DB node."
                ],
                "missing_information": [
                    "VPC network latency & packet loss metrics",
                    "Database CPU, IOPS, and health check telemetry"
                ],
                "confidence_score": score1,
                "confidence_basis": basis1,
                "confidence_factors": factors1
            })
            hypotheses.append({
                "rank": 2,
                "title": "Database Resource Saturation / Lock Contention",
                "description": "High CPU or lock contention on the database host may cause queries to exceed client socket timeouts.",
                "supporting_evidence": verified_snippets[:2],
                "verified_evidence": verified_snippets[:2],
                "assumptions": ["Assumes DB host is online but unable to respond within client timeout."],
                "missing_information": ["DB slow query logs and active lock tree"],
                "confidence_score": round(max(0.45, score1 - 0.16), 2),
                "confidence_basis": "Alternative explanation for timeout signatures",
                "confidence_factors": {"secondary_hypothesis": True}
            })
            proposed_fixes.append({
                "category": "IMMEDIATE_MITIGATION",
                "title": "Verify Primary DB Health & Failover Readiness",
                "description": "Check primary database availability and initiate controlled failover to a healthy replica if primary is unresponsive.",
                "rationale": "Restores database connectivity if the primary instance is degraded.",
                "action_items": [
                    "Check database instance health and network reachability from app pods",
                    "Verify security groups and route tables",
                    "Execute controlled failover only after confirming primary failure"
                ],
                "verification_steps": [
                    "Confirm SELECT 1 succeeds from application host",
                    "Verify circuit breaker closes and error rate drops"
                ]
            })
            next_steps.extend([
                "Check VPC routing, security groups, and DNS resolution for DB endpoint",
                "Review database slow query log for blocking locks"
            ])

        # Case 3: Authentication / JWT / 500 error
        elif "auth" in combined_text or "jwt" in combined_text or "signature" in combined_text:
            score1, factors1, basis1 = self._compute_confidence(0.80, ev_count, has_code, has_traceback)
            hypotheses.append({
                "rank": 1,
                "title": "JWT Key Cache Miss / Key Rotation Desynchronization",
                "description": f"Authentication verification failures in '{service}' triggered HTTP 500 errors across {ev_count} log(s).",
                "supporting_evidence": verified_snippets,
                "verified_evidence": verified_snippets,
                "assumptions": [
                    "Assumes signing keys rotated before downstream services refreshed their local JWKS cache."
                ],
                "missing_information": [
                    "JWKS endpoint availability and cache TTL configuration",
                    "Recent key rotation audit log"
                ],
                "confidence_score": score1,
                "confidence_basis": basis1,
                "confidence_factors": factors1
            })
            hypotheses.append({
                "rank": 2,
                "title": "Unhandled KeyError Exception Path Returning HTTP 500",
                "description": "Missing defensive handling for unknown key IDs converts expected 401 Unauthorized responses into 500 crashes.",
                "supporting_evidence": verified_snippets[:2],
                "verified_evidence": verified_snippets[:2],
                "assumptions": ["Assumes missing try/except around key lookup in auth middleware."],
                "missing_information": ["Full auth handler stack trace"],
                "confidence_score": round(max(0.50, score1 - 0.14), 2),
                "confidence_basis": "Secondary defect explaining 500 status instead of 401",
                "confidence_factors": {"secondary_hypothesis": True}
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Implement Lazy JWKS Key Refresh & Safe 401 Handling",
                "description": "Fetch unknown key IDs from JWKS on cache miss and return 401 Unauthorized instead of 500 if verification still fails.",
                "rationale": "Prevents key-rotation outages and unhandled 500 crashes.",
                "action_items": [
                    "Add JWKS refresh-on-miss with rate-limited caching",
                    "Catch KeyError/SignatureVerificationError and return HTTP 401"
                ],
                "code_diff": "--- a/services/auth.py\n+++ b/services/auth.py\n@@ -10,2 +10,5 @@\n if kid not in self.public_keys:\n-    raise KeyError('Public key missing')\n+    self.public_keys[kid] = self.fetch_remote_jwks_key(kid)\n return self.public_keys[kid]",
                "verification_steps": [
                    "Test token signed with rotated key ID",
                    "Verify invalid tokens return HTTP 401 rather than 500"
                ]
            })
            next_steps.extend([
                "Verify JWKS endpoint reachability and TLS certificate validity",
                "Confirm key rotation grace period covers active token TTLs"
            ])

        # Case 4: Memory Error / OOM
        elif "memory" in combined_text or "oom" in combined_text or "sigkill" in combined_text:
            score1, factors1, basis1 = self._compute_confidence(0.82, ev_count, has_code, has_traceback)
            hypotheses.append({
                "rank": 1,
                "title": "Unbounded In-Memory Processing Leading to OOM Termination",
                "description": f"Service '{service}' hit memory exhaustion / OOM signals across {ev_count} log(s).",
                "supporting_evidence": verified_snippets,
                "verified_evidence": verified_snippets,
                "assumptions": [
                    "Assumes batch/export workload buffers full dataset in RAM instead of streaming."
                ],
                "missing_information": [
                    "Container cgroup memory limit and RSS profile",
                    "Input payload size triggering the OOM event"
                ],
                "confidence_score": score1,
                "confidence_basis": basis1,
                "confidence_factors": factors1
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Switch Batch Processing to Streaming / Chunked Iteration",
                "description": "Process large datasets in bounded chunks instead of loading full payloads into memory.",
                "rationale": "Keeps resident memory flat regardless of dataset size.",
                "action_items": [
                    "Replace full-buffer reads with chunked streaming iterator",
                    "Configure memory alert thresholds at 80% cgroup limit"
                ],
                "code_diff": "--- a/services/report_generator.py\n+++ b/services/report_generator.py\n@@ -12,2 +12,4 @@\n- buffer = unbuffered_dataset.read_all()\n+ for chunk in unbuffered_dataset.iter_chunks(chunk_size=1024*1024*50):\n+     self.process_chunk(chunk)",
                "verification_steps": [
                    "Benchmark memory RSS on multi-GB test payload",
                    "Confirm peak memory stays well below container limit"
                ]
            })
            next_steps.extend([
                "Inspect container memory limits and OOM killer dmesg events",
                "Check for concurrent memory-heavy jobs scheduled on the same node"
            ])

        # Default Generic Anomaly
        else:
            score1, factors1, basis1 = self._compute_confidence(0.62, ev_count, has_code, has_traceback)
            hypotheses.append({
                "rank": 1,
                "title": f"Unhandled Application Errors in {service}",
                "description": f"Service '{service}' logged {ev_count} anomalous error(s) requiring targeted investigation.",
                "supporting_evidence": verified_snippets,
                "verified_evidence": verified_snippets,
                "assumptions": [
                    "Assumes application-level exception or downstream dependency failure not covered by known signatures."
                ],
                "missing_information": [
                    "Distributed trace spans around failing requests",
                    "Recent deployment diff for affected service"
                ],
                "confidence_score": score1,
                "confidence_basis": basis1,
                "confidence_factors": factors1
            })
            proposed_fixes.append({
                "category": "MONITORING_IMPROVEMENT",
                "title": "Inspect Trace Context & Recent Deployment Diff",
                "description": "Correlate failing log timestamps with recent deployments and distributed traces.",
                "rationale": "Narrows down root cause when no known failure signature matches.",
                "action_items": [
                    "Correlate X-Trace-Id across upstream/downstream services",
                    "Review recent configuration or code changes"
                ],
                "verification_steps": [
                    "Confirm error rate returns to baseline after mitigation"
                ]
            })
            next_steps.append("Inspect full stack traces and recent deployment history for this service")

        # Sort hypotheses by confidence descending and re-assign ranks 1..N
        hypotheses.sort(key=lambda h: h["confidence_score"], reverse=True)
        for idx, h in enumerate(hypotheses, start=1):
            h["rank"] = idx

        return {
            "analysis_mode": "fallback_deterministic",
            "hypotheses": hypotheses,
            "proposed_fixes": proposed_fixes,
            "next_debugging_steps": next_steps
        }

llm_service = LLMService()
