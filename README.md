# AI DevOps Agent: Multi-Agent Generative AI for Intelligent Log Monitoring, Anomaly Detection, Root Cause Analysis, and Fix Recommendation

[![Python](https://img.shields.io/badge/Python-3.13+-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19.3+-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7+-3178C6.svg)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC.svg)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

An enterprise-grade, multi-agent Site Reliability Engineering (SRE) and DevOps web application that continuously monitors application logs, isolates cascading errors and suspicious patterns, clusters them into incidents, investigates root causes using specialized autonomous agents, surfaces code context citations without hallucination, formulates safe proposed fixes with verification checklists, and generates downloadable incident reports.

---

## 1. Project Overview & Architecture

### System Architecture Diagram
```
                     +---------------------------------------+
                     |         Frontend Web Dashboard        |
                     |  (React 19 + TypeScript + Tailwind)   |
                     +-------------------+-------------------+
                                         | REST / JSON
                                         v
                     +---------------------------------------+
                     |           FastAPI API Gateway         |
                     |       (SQLite Persistence Layer)      |
                     +-------------------+-------------------+
                                         |
                                         v
                     +---------------------------------------+
                     |     Central Multi-Agent Orchestrator  |
                     +-------------------+-------------------+
                                         |
    +------------------------------------+------------------------------------+
    |                   |                    |               |                |
    v                   v                    v               v                v
[1. Ingestion]  [2. Anomaly Det.]    [3. Code Context]  [4. RCA]       [5. Solutions]  [6. Reporting]
 - Multi-format   - HTTP 5xx surge     - Local search     - Hypotheses   - Immediate      - Exec summary
 - Multiline TB   - Exception detect   - Filename & line  - Heuristic      mitigations    - Timeline
 - Schema norm    - Statistical window - No fabrication     confidence   - Config patches - Markdown/JSON
 - Malformed safe - Incident clusters                     - Evidence     - Safe approval    export
```

### Specialized Agents & Responsibilities

| Agent | Responsibility | Implementation Details |
|---|---|---|
| **1. Log Ingestion Agent** | Normalizes raw logs, group multiline tracebacks, validates file types (`.log`, `.txt`) and enforce 10MB limits. | `app/agents/log_ingestion.py`, `app/services/log_parser.py` |
| **2. Anomaly Detection Agent** | Detects `ERROR`, `CRITICAL`, `FATAL`, HTTP 5xx codes, and frequency threshold spikes; clusters related errors by service. | `app/agents/anomaly_detection.py` (explicitly marks rule-based alerts vs ML scores) |
| **3. Code Context Agent** | Retrieves source code context from connected repositories (`sample_codebase/`) using keyword matching without fabricating citations. | `app/agents/code_context.py`, `app/services/code_search.py` |
| **4. Root Cause Analysis (RCA) Agent** | Evaluates incident evidence, generates ranked hypotheses, missing information checklists, and heuristic confidence scores. | `app/agents/root_cause.py`, `app/services/llm_service.py` |
| **5. Solution Generation Agent** | Synthesizes immediate mitigations, configuration changes, and code diffs tagged as requiring verification. | `app/agents/solution_generation.py` |
| **6. Reporting Agent** | Formulates structured incident reports with executive summaries, chronological event timelines, and Markdown/JSON export. | `app/agents/reporting.py` |

---

## 2. Prerequisites

- **Python**: Version `3.10+` (tested on Python `3.13.1`)
- **Node.js**: Version `18+` (tested on Node `v22.14.0`, npm `10.9.2`)
- **OS**: Windows (PowerShell), macOS, or Linux

---

## 3. Installation & Setup (Windows PowerShell)

### Step 1: Clone or Navigate to the Workspace
```powershell
cd c:\Users\DELL\OneDrive\Desktop\dnn_eval
```

### Step 2: Set Up Backend Virtual Environment
```powershell
# Create Python virtual environment
python -m venv backend\.venv

# Activate virtual environment
.\backend\.venv\Scripts\Activate.ps1

# Install backend dependencies
pip install -r backend\requirements.txt
```

### Step 3: Set Up Frontend Dependencies
```powershell
cd frontend
npm install
cd ..
```

### Step 4: Environment Variables (Optional)
Copy `.env.example` to `.env` if you wish to configure an external LLM API key (Google Gemini or OpenAI). If no API key is provided, the system seamlessly operates in **Deterministic Fallback Mode**, providing full demonstration capability without external dependencies:
```powershell
Copy-Item .env.example .env
```

---

## 4. Running the Application

### Option A: Start Both Services via Terminal

**Terminal 1 (Backend - Port 8000):**
```powershell
cd c:\Users\DELL\OneDrive\Desktop\dnn_eval
& ".\backend\.venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```
API Documentation will be accessible at: `http://127.0.0.1:8000/docs`

**Terminal 2 (Frontend - Port 5173):**
```powershell
cd c:\Users\DELL\OneDrive\Desktop\dnn_eval\frontend
npm run dev
```
Dashboard will be accessible at: `http://localhost:5173/`

---

## 5. Running the Automated Tests

### Backend Tests (Pytest)
Runs 11 automated test suites covering log ingestion, multiline traceback preservation, malformed log resilience, anomaly detection, incident grouping, the multi-agent orchestrator pipeline, and FastAPI REST endpoints:
```powershell
cd c:\Users\DELL\OneDrive\Desktop\dnn_eval
.\backend\.venv\Scripts\pytest backend\tests -v
```

### Frontend Tests (Vitest)
Runs component unit and integration tests:
```powershell
cd c:\Users\DELL\OneDrive\Desktop\dnn_eval\frontend
npm test
```

---

## 6. End-to-End Demonstration Walkthrough

1. Open `http://localhost:5173/` in your browser.
2. In the **Instant Demo Scenarios** banner at the top, click **"Full Production Sim"** (or any specific failure scenario such as **"DB Timeout"** or **"Pool Exhaustion"**).
3. Observe the **Overview Cards** dynamically calculate:
   - Total Logs Processed (e.g. 24)
   - Errors & Warnings (7 errors, 3 warnings)
   - Grouped Incidents (e.g. 2 correlated incidents)
   - Severity Distribution (CRITICAL, HIGH, MEDIUM)
4. Review the **Ingested Log Stream** table below:
   - Filter logs by severity (`ERROR`, `WARN`, `INFO`).
   - Filter by service (e.g. `order-service`, `payment-gateway`).
   - Click on any log row to expand and inspect the unaltered raw log line and extracted metadata.
5. In the **Detected Incidents** panel, click **"Run Multi-Agent RCA"** on the database connection pool exhaustion incident.
6. Watch the **Central Orchestrator Stepper** progress across all 6 agents (Ingestion -> Anomaly Detection -> Code Context -> RCA -> Solution Gen -> Reporting).
7. Inspect the generated investigation results:
   - **Root Cause Analysis Tab**: View the ranked hypothesis (*Database Connection Pool Starvation*), heuristic confidence meter (88%), supporting evidence, and missing information checklist.
   - **Code Context Tab**: View real excerpts cited from `services/database.py` with line numbers and relevance rationale.
   - **Remediations Tab**: View proposed configuration changes (e.g. `DB_MAX_CONNECTIONS=50`), suggested code patches (`with self.pool.connection() as conn:`), and verification checklist.
   - **Timeline Tab**: Review the chronological progression of the failure.
8. Click **"Export .MD"** or **"Export JSON"** to download the structured incident report.
9. To test your own log files, drag and drop any `.log` or `.txt` file into the **Log Ingestion Agent** upload area.
10. Click **"Clear DB"** in the top navigation bar anytime to reset the SQLite database.

---

## 7. Sample Log Scenarios Included

All 6 required failure and operational scenarios are provided under `sample_logs/`:
1. `database_timeout.log`: PostgreSQL connection timeouts (`psycopg2.OperationalError`), slow queries, and circuit breaker activation.
2. `pool_exhaustion.log`: Traffic surge causing `PoolExhaustedError`, HTTP 503 Service Unavailable, and thread starvation.
3. `http500_auth_failures.log`: Key rotation event leading to JWT `SignatureVerificationError` and cascading HTTP 500 crashes.
4. `memory_leak_warning.log`: Background report generation exceeding cgroup memory limit, resulting in `MemoryError` and Linux OOM killer termination.
5. `production_mixed_sample.log`: Combined stream of healthy ingress traffic and cascading microservice failures.

---

## 8. Milestone 1 Implemented Features & Next 50% Roadmap

### Milestone 1 (First 50% — Completed)
- [x] Multi-format log ingestion supporting ISO 8601, syslog, and bracketed formats.
- [x] Multiline stack trace grouping preserving original unaltered log lines.
- [x] File extension validation and upload size restriction (10MB).
- [x] Transparent rule-based & statistical threshold anomaly detection.
- [x] Error clustering into correlated service incidents.
- [x] Code Context Agent searching local repository without hallucination.
- [x] Root Cause Analysis Agent with heuristic confidence estimation.
- [x] Solution Generation Agent with categorized mitigations and verification tags.
- [x] Reporting Agent with Markdown & JSON export.
- [x] Central Orchestrator coordinating sequential agent execution and shared state.
- [x] SQLite persistence layer surviving server restarts.
- [x] Configurable Gemini/OpenAI integration with transparent deterministic fallback.
- [x] Professional dark developer dashboard (React 19, TypeScript, Tailwind CSS).
- [x] 11 backend Pytest tests and 3 frontend Vitest tests passing with 100% success rate.

### Milestone 2 (Remaining 50% Roadmap)
- [ ] **LangGraph / CrewAI Orchestration**: Migrate sequential orchestrator to parallel execution graphs with cyclical feedback.
- [ ] **Vector Embeddings & RAG**: Implement FAISS/ChromaDB indexing for semantic search across runbooks and postmortems.
- [ ] **Unsupervised ML Anomaly Detection**: Integrate Isolation Forest / One-Class SVM on log feature vectors to compute true ML anomaly scores.
- [ ] **GitHub / GitLab Integration**: Automatically open pull requests with suggested code diffs upon operator approval.
- [ ] **Prometheus / OpenTelemetry Ingestion**: Correlate log error spikes with CPU/memory metric metrics in real-time.
- [ ] **Docker & Helm Packaging**: Containerize backend and frontend with Docker Compose for single-command production deployment.
