# AI DevOps Agent: Multi-Agent Generative AI for Intelligent Log Monitoring, Anomaly Detection, Root Cause Analysis, and Fix Recommendation

[![Python](https://img.shields.io/badge/Python-3.13+-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19.3+-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7+-3178C6.svg)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC.svg)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

An enterprise-grade, multi-agent Site Reliability Engineering (SRE) and Security Operations Center (SOC) platform that ingests application logs, detects sliding-window anomalies, scans for cybersecurity threats, computes 0–100 service health scores, investigates root causes with grounded code context, supports team incident assignment and comments, and exposes OpenTelemetry tracing and Prometheus metrics.

---

## 1. Architecture & Complete Multi-Agent Workflow

```
+-------------------------------------------------------------------+
|             Public Landing Page & Enterprise Dashboard            |
|   React 19 + TypeScript + Tailwind CSS (Nginx in Docker)          |
|   - Public Landing Page (Home, Features, Security, How It Works)  |
|   - Collapsible 7-Tab Sidebar:                                    |
|     Overview | Log Explorer | Incidents | Security Center         |
|     Reports  | Observability | Settings                           |
+---------------------------------+---------------------------------+
                                  | REST / JSON (/api/* + HttpOnly Cookie)
                                  v
+-------------------------------------------------------------------+
|                   FastAPI Gateway & Security Layer                |
|   - Argon2id Auth & Sessions     - Sliding-Window Rate Limiter    |
|   - OpenTelemetry Root Spans     - Prometheus /metrics            |
|   - SQLite Persistence (WAL Mode + Foreign Keys + User Isolation) |
+---------------------------------+---------------------------------+
                                  |
         +------------------------+------------------------+
         |                                                 |
         v                                                 v
+-------------------------------------+   +-------------------------+
|    Central Multi-Agent Orchestrator |   |    Security Center      |
|  Stage 1: Ingestion -> Anomaly Det. |   |  - Brute Force          |
|  Stage 2: Code Context -> RCA ->    |   |  - SQL Injection        |
|           Solution -> Reporting     |   |  - XSS / 401-403        |
+-------------------------------------+   |  - Suspicious IP        |
                                          |  - Privilege Escalation |
                                          +-------------------------+
```

### Specialized Agents
1. **Log Ingestion Agent (`backend/app/agents/log_ingestion.py`)**: Validates `.log`/`.txt` extensions and size limits, parses ISO-8601/syslog/bracketed timestamps, preserves multiline stack traces intact, and handles malformed lines safely.
2. **Anomaly Detection Agent (`backend/app/agents/anomaly_detection.py`)**: Identifies `ERROR`/`CRITICAL`/`FATAL`, HTTP 5xx responses, and exceptions; applies sliding-window spike detection (`ERROR_SPIKE_WINDOW_SECONDS`) and temporal+service clustering (`INCIDENT_GROUPING_WINDOW_SECONDS`).
3. **Code Context Agent (`backend/app/agents/code_context.py`)**: Searches connected local source code (`sample_codebase/`) for matching symbols and lines without fabricating paths or snippets.
4. **Root Cause Analysis Agent (`backend/app/agents/root_cause.py`)**: Produces ranked hypotheses (`Rank #1..N`) via Gemini/OpenAI or deterministic fallback, explicitly separating `verified_evidence` from `assumptions` and providing transparent `confidence_factors`.
5. **Solution Generation Agent (`backend/app/agents/solution_generation.py`)**: Generates categorized fixes (`IMMEDIATE_MITIGATION`, `CONFIGURATION_CHANGE`, `CODE_PATCH`, `MONITORING_IMPROVEMENT`), scans for dangerous commands, and enforces `requires_human_approval=True`.
6. **Reporting Agent (`backend/app/agents/reporting.py`)**: Synthesizes executive summaries, chronological timelines, and downloadable `.md` and `.json` incident reports.

---

## 2. Observability, Security & Reliability Features

### Observability
- **OpenTelemetry Tracing**: Distributed spans across HTTP requests, orchestrator stages, individual agents (`agent.<name>`), and LLM calls (`X-Trace-Id` response header).
- **Prometheus Metrics (`GET /metrics`)**: Exposes `devops_agent_http_requests_total`, `devops_agent_http_request_duration_seconds`, `devops_agent_executions_total`, `devops_agent_execution_duration_seconds`, `devops_agent_failures_total`, `devops_agent_retries_total`, and `devops_agent_llm_calls_total`.
- **Structured JSON Logging**: Single-line JSON logs correlated with active `trace_id` and `span_id`.
- **Dashboard Telemetry (`GET /api/observability`)**: Live API latency (avg/P95), agent execution stats, retry/failure counters, and recent trace spans rendered in the UI.

### Security & Reliability
- **Cybersecurity Threat Detection (`backend/app/services/security_detector.py`)**: Scans uploaded logs for Brute Force, SQL Injection, XSS, Unauthorized Access (401/403), Suspicious IP Activity, and Privilege Escalation indicators—isolated per user, deduplicated, credential-sanitized, and never auto-blocking or auto-executing.
- **Service Health Score (`backend/app/services/health_score.py`)**: Computes 0–100 health scores (`HEALTHY` 85–100, `DEGRADED` 60–84, `CRITICAL` 0–59) from deduplicated 24h incident penalties.
- **Collaboration**: Incident assignment/reassignment/unassignment and chronological author-scoped comments.
- **Authentication**: Argon2id password hashing, `HttpOnly` cookie sessions, and per-user data isolation.
- **Rate Limiting & Upload Security**: Sliding-window rate limiter (`RATE_LIMIT_RPM`), streaming 64KB chunked upload validation (`413`), filename sanitization, and binary null-byte rejection (`400`).

---

## 3. Local Development Setup

### Prerequisites
- Python `3.10+` (tested on `3.13.1`)
- Node.js `18+` (tested on `v22`)

### Backend Setup
```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item .env.example .env
```

### Frontend Setup
```powershell
cd frontend
npm install
cd ..
```

### Run Services
```powershell
# Terminal 1: Backend (Port 8000)
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload

# Terminal 2: Frontend (Port 5173)
npm --prefix frontend run dev
```

---

## 4. Docker & Production Deployment

### Single-Command Deployment with Docker Compose
1. Copy and configure production environment variables:
   ```bash
   cp .env.example .env
   # Set ADMIN_API_KEY, CORS_ORIGINS, and optional GEMINI_API_KEY / OPENAI_API_KEY
   ```
2. Build and start both containers:
   ```bash
   docker compose up --build -d
   ```
3. Access the platform:
   - **Frontend Dashboard**: `http://localhost:3000`
   - **Backend API Docs**: `http://localhost:8000/docs`
   - **Prometheus Metrics**: `http://localhost:8000/metrics`

### CI/CD
GitHub Actions workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) automatically runs on every push/PR to `main`:
- Full backend `pytest` suite (`backend/tests`)
- Frontend `vitest run` and production `tsc -b && vite build`

### Deploy the complete app to Render (free)
The Render Blueprint in [`render.yaml`](render.yaml) builds one Docker web service containing both the React frontend and FastAPI backend. The frontend and API share the same origin, so no separate frontend service or CORS configuration is needed.

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint**, connect the repository, and deploy. Render builds the service from `backend/Dockerfile`.
3. Open the generated `https://<service-name>.onrender.com` URL. The dashboard is served at `/`; the API health check is at `/api/health`.

The app runs without an LLM key using the built-in deterministic analysis. To enable Gemini later, add `GEMINI_API_KEY` in the Render service's environment settings and set `LLM_PROVIDER=gemini`, then redeploy.

**Free-tier limitations:** Render free web services sleep when idle and may take a short time to wake up. Their filesystem is ephemeral, so the SQLite database (including accounts and uploaded data) can be lost when the service restarts or redeploys. This Blueprint deliberately does not attach a paid persistent disk. For durable production data, use a paid Render instance with a persistent disk or migrate the app to a managed database.

---

## 5. Automated Testing

```powershell
# Backend (25 tests: agents, orchestrator, analytics, observability, security, stress)
.\backend\.venv\Scripts\pytest backend\tests -v

# Frontend (6 test files, 10 tests)
npm --prefix frontend test
```
