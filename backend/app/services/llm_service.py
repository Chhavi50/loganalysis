"""LLM Integration Service with transparent deterministic fallback logic."""
import json
import logging
from typing import Dict, Any, List, Optional
import httpx
from app.config import settings
from app.models.schemas import Hypothesis, ProposedFix, FixCategory

logger = logging.getLogger(__name__)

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
        Uses external LLM if configured; otherwise invokes transparent deterministic fallback logic.
        """
        if self.is_llm_configured:
            try:
                if self.provider == "gemini":
                    return await self._call_gemini(incident_title, service, severity, evidence_logs, code_context)
                elif self.provider == "openai":
                    return await self._call_openai(incident_title, service, severity, evidence_logs, code_context)
            except Exception as e:
                logger.warning(f"External LLM invocation failed ({e}), falling back to deterministic heuristics.")

        # Fallback deterministic analysis
        return self._generate_fallback_analysis(incident_title, service, severity, evidence_logs, code_context)

    async def _call_gemini(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str]
    ) -> Dict[str, Any]:
        """Call Google Gemini REST API."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent?key={self.gemini_key}"
        
        prompt = f"""
You are an expert Site Reliability Engineer (SRE) and DevOps AI agent.
Analyze the following production incident:
Title: {incident_title}
Service: {service}
Severity: {severity}

Log Evidence:
{chr(10).join(evidence_logs[:15])}

Code Context Excerpts:
{code_context or "No relevant code context available"}

Provide a valid JSON response matching this schema exactly without markdown formatting:
{{
  "analysis_mode": "llm",
  "hypotheses": [
    {{
      "rank": 1,
      "title": "Short title",
      "description": "Detailed explanation",
      "supporting_evidence": ["item 1", "item 2"],
      "missing_information": ["item 1"],
      "confidence_score": 0.85,
      "confidence_basis": "Model inference from error signatures and code context"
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
}}
"""
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"}
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, json=payload)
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
        prompt = f"""
You are an expert Site Reliability Engineer (SRE).
Analyze the following incident:
Title: {incident_title}
Service: {service}
Severity: {severity}

Log Evidence:
{chr(10).join(evidence_logs[:15])}

Code Context:
{code_context or "None"}

Respond ONLY with valid JSON conforming to the requested schema.
"""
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

    def _generate_fallback_analysis(
        self,
        incident_title: str,
        service: str,
        severity: str,
        evidence_logs: List[str],
        code_context: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Deterministic, rule-based fallback analysis for demo / offline operation.
        Explicitly labeled as fallback logic with transparent heuristic confidence.
        """
        combined_text = (incident_title + " " + " ".join(evidence_logs)).lower()
        
        hypotheses = []
        proposed_fixes = []
        next_steps = []

        # Case 1: Pool Exhaustion
        if "pool" in combined_text or "poolexhausted" in combined_text or "queuepool" in combined_text:
            hypotheses.append({
                "rank": 1,
                "title": "Database Connection Pool Starvation",
                "description": "Incoming concurrent requests exceeded configured pool size, or connection leaks prevented pool return, triggering queue timeouts.",
                "supporting_evidence": [
                    "Error log contains explicit 'PoolExhaustedError' or 'QueuePool limit reached'",
                    f"Traffic spike or slow queries in service '{service}' exhausted available slots"
                ],
                "missing_information": [
                    "Active connection metrics (DB client vs DB server connections)",
                    "List of unclosed transaction cursors in code"
                ],
                "confidence_score": 0.88,
                "confidence_basis": "Rule-based pattern match on PoolExhaustedError and connection wait timeout"
            })
            proposed_fixes.append({
                "category": "CONFIGURATION_CHANGE",
                "title": "Increase Connection Pool Capacity & Adjust Timeouts",
                "description": "Scale up DB_MAX_CONNECTIONS from 20 to 50 and tune DB_POOL_TIMEOUT_SECONDS to mitigate short spikes.",
                "rationale": "Provides buffer for burst traffic and reduces immediate thread starvation.",
                "action_items": [
                    "Update environment variable DB_MAX_CONNECTIONS=50",
                    "Configure pool_recycle=1800 to prevent stale connections",
                    "Restart affected worker pods gracefully"
                ],
                "config_snippet": "DB_MAX_CONNECTIONS=50\nDB_POOL_TIMEOUT_SECONDS=10.0\nDB_POOL_RECYCLE=1800",
                "verification_steps": [
                    "Deploy change to staging environment",
                    "Simulate 50 concurrent transactions via load test",
                    "Check connection metrics dashboard for 0 rejected requests"
                ]
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Enforce Context Manager for Connection Handling",
                "description": "Wrap all database acquisitions in 'with db.get_connection() as conn:' to ensure safe release in finally block.",
                "rationale": "Prevents connection leaks during unhandled exceptions.",
                "action_items": [
                    "Audit database.py and query call sites",
                    "Replace manual .getconn() and .putconn() with context manager"
                ],
                "code_diff": "--- a/services/database.py\n+++ b/services/database.py\n@@ -30,3 +30,6 @@\n- conn = self.pool.getconn()\n- return cursor.fetchall()\n+ with self.pool.connection() as conn:\n+     with conn.cursor() as cursor:\n+         return cursor.fetchall()",
                "verification_steps": [
                    "Run unit test suite with mock connection pool",
                    "Verify active connections return to base count after query"
                ]
            })
            next_steps.extend([
                "Inspect PostgreSQL pg_stat_activity for long-running idle in transaction states",
                "Check server pgbouncer or RDS connection limits"
            ])

        # Case 2: Database Timeout / Connection Refused
        elif "timeout" in combined_text or "operationalerror" in combined_text:
            hypotheses.append({
                "rank": 1,
                "title": "Database Network Partition or Primary Host Unreachable",
                "description": "Network connectivity timeout between application pod and database host 'db-primary.prod.internal'.",
                "supporting_evidence": [
                    "OperationalError: Connection to database host timed out after 30000ms",
                    "Circuit breaker tripped to open state"
                ],
                "missing_information": [
                    "Network VPC route latency metrics",
                    "Database server CPU/Memory health check logs"
                ],
                "confidence_score": 0.85,
                "confidence_basis": "Rule-based pattern match on socket/connection timeout"
            })
            proposed_fixes.append({
                "category": "IMMEDIATE_MITIGATION",
                "title": "Trigger Database Failover to Read/Write Replica",
                "description": "Promote standby replica or switch DNS record if primary node is non-responsive.",
                "rationale": "Restores write capability if primary DB node has failed.",
                "action_items": [
                    "Verify primary DB instance status in cloud console",
                    "Execute failover command if primary health check fails",
                    "Reset circuit breaker after connectivity restores"
                ],
                "verification_steps": [
                    "Ping database endpoint from pod terminal",
                    "Verify successful SELECT 1 query response"
                ]
            })
            next_steps.extend([
                "Check cloud provider VPC routing table and security groups",
                "Review DB slow query log for table locks blocking queries"
            ])

        # Case 3: Authentication / JWT / 500 error
        elif "auth" in combined_text or "jwt" in combined_text or "signature" in combined_text:
            hypotheses.append({
                "rank": 1,
                "title": "Public Key Cache Eviction & Key Rotation Desynchronization",
                "description": "JWT tokens signed with older kid ('rsa_key_2026_q3') failed verification because the auth keystore rotated without retaining historical keys in cache.",
                "supporting_evidence": [
                    "SignatureVerificationError for kid='rsa_key_2026_q3'",
                    "HTTP 500 crashes observed during token introspection"
                ],
                "missing_information": [
                    "JWKS endpoint availability logs",
                    "Token issuer timestamp vs key rotation schedule"
                ],
                "confidence_score": 0.90,
                "confidence_basis": "SignatureVerificationError and missing kid in keystore"
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Implement Lazy Key Refresh on Cache Miss",
                "description": "Update get_public_key(kid) to fetch public key from JWKS endpoint on cache miss before raising KeyError.",
                "rationale": "Prevents 500 crashes for tokens generated prior to recent key rotation.",
                "action_items": [
                    "Add fallback JWKS HTTP fetch in auth_service.py",
                    "Cache previously active keys for grace period (e.g. 7 days)"
                ],
                "code_diff": "--- a/services/auth.py\n+++ b/services/auth.py\n@@ -10,2 +10,5 @@\n if kid not in self.public_keys:\n-    raise KeyError('Public key missing')\n+    self.public_keys[kid] = self.fetch_remote_jwks_key(kid)\n return self.public_keys[kid]",
                "verification_steps": [
                    "Test with synthetic token signed with previous key",
                    "Confirm 200 OK returned instead of 500 Internal Server Error"
                ]
            })
            next_steps.extend([
                "Verify JWKS endpoint health and SSL certificate expiration",
                "Audit token expiration TTL in mobile client applications"
            ])

        # Case 4: Memory Error / OOM
        elif "memory" in combined_text or "oom" in combined_text or "sigkill" in combined_text:
            hypotheses.append({
                "rank": 1,
                "title": "Unbounded In-Memory Batch Loading Leading to OOM Termination",
                "description": "Worker attempted to load multi-gigabyte dataset directly into process RAM via read_all(), exceeding container memory limit.",
                "supporting_evidence": [
                    "MemoryError during chunk aggregation",
                    "SIGKILL received from Linux OOM killer at 94% memory pressure"
                ],
                "missing_information": [
                    "Exact payload size of export job",
                    "Container cgroup memory swap configuration"
                ],
                "confidence_score": 0.92,
                "confidence_basis": "MemoryError exception and OOM killer log signature"
            })
            proposed_fixes.append({
                "category": "CODE_PATCH",
                "title": "Implement Streaming / Chunked Dataset Processing",
                "description": "Refactor read_all() to use generator-based streaming chunks of 50MB.",
                "rationale": "Keeps resident memory footprint constant regardless of export size.",
                "action_items": [
                    "Replace read_all() with chunked stream iterator",
                    "Set container memory request and limit to 8GB as temporary safety buffer"
                ],
                "code_diff": "--- a/services/report_generator.py\n+++ b/services/report_generator.py\n@@ -12,2 +12,4 @@\n- buffer = unbuffered_dataset.read_all()\n+ for chunk in unbuffered_dataset.iter_chunks(chunk_size=1024*1024*50):\n+     self.process_chunk(chunk)",
                "verification_steps": [
                    "Generate test report for 5GB dataset",
                    "Monitor memory usage to ensure it remains < 500MB"
                ]
            })
            next_steps.extend([
                "Configure cgroup memory alarms in container monitoring",
                "Check for concurrent export workers running on same node"
            ])

        # Default Generic Anomaly
        else:
            hypotheses.append({
                "rank": 1,
                "title": "Application Exception in Upstream Service",
                "description": f"Service '{service}' encountered unexpected errors or unhandled status codes in recent operation.",
                "supporting_evidence": evidence_logs[:3],
                "missing_information": [
                    "Distributed trace spans (OpenTelemetry)",
                    "Service dependency topology"
                ],
                "confidence_score": 0.70,
                "confidence_basis": "Generic error log frequency and status code inspection"
            })
            proposed_fixes.append({
                "category": "MONITORING_IMPROVEMENT",
                "title": "Enable Verbose Tracing & Error Boundary",
                "description": "Add try/except handlers and structured tracing to identify intermittent fault source.",
                "rationale": "Isolates the root failure and prevents full request disruption.",
                "action_items": [
                    "Attach OpenTelemetry middleware to service",
                    "Review deployment diff from latest release"
                ],
                "verification_steps": [
                    "Trigger health check endpoint and verify error rates drop to zero"
                ]
            })
            next_steps.append("Check recent git commits or deployment events for this service")

        return {
            "analysis_mode": "fallback_deterministic",
            "hypotheses": hypotheses,
            "proposed_fixes": proposed_fixes,
            "next_debugging_steps": next_steps
        }

llm_service = LLMService()
