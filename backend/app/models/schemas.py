"""Pydantic schemas and data models for AI DevOps Agent."""
from __future__ import annotations
from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class LogLevel(str, Enum):
    DEBUG = "DEBUG"
    INFO = "INFO"
    WARN = "WARN"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"
    FATAL = "FATAL"
    UNKNOWN = "UNKNOWN"

class SeverityLevel(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INFO = "INFO"

class DetectionMethod(str, Enum):
    RULE_BASED = "RULE_BASED"
    STATISTICAL_THRESHOLD = "STATISTICAL_THRESHOLD"
    HYBRID = "HYBRID"

class IncidentStatus(str, Enum):
    DETECTED = "DETECTED"
    INVESTIGATING = "INVESTIGATING"
    ANALYZED = "ANALYZED"
    RESOLVED = "RESOLVED"

class LogEntry(BaseModel):
    id: str
    timestamp: Optional[str] = None
    severity: LogLevel = LogLevel.UNKNOWN
    service: str = "unknown"
    message: str
    raw_log: str
    line_number: int = 1
    metadata: Dict[str, Any] = Field(default_factory=dict)

class IncidentAssignment(BaseModel):
    incident_id: str
    assigned_to_user_id: str
    assigned_to_name: str
    assigned_to_email: str
    assigned_by_user_id: Optional[str] = None
    assigned_at: str


class AssignIncidentRequest(BaseModel):
    assigned_to_user_id: str


class IncidentComment(BaseModel):
    id: str
    incident_id: str
    user_id: str
    author_name: str
    author_email: str
    content: str
    created_at: str
    updated_at: str


class CommentPayload(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class Incident(BaseModel):
    id: str
    title: str
    service: str
    severity: SeverityLevel
    status: IncidentStatus = IncidentStatus.DETECTED
    created_at: str
    first_seen: str
    last_seen: str
    error_count: int
    detection_method: DetectionMethod
    detection_reason: str
    ml_anomaly_score: Optional[float] = None
    ml_model_used: Optional[str] = "None (Rule-based / statistical threshold only)"
    evidence_log_ids: List[str] = Field(default_factory=list)
    evidence_logs: List[LogEntry] = Field(default_factory=list)
    assignment: Optional[IncidentAssignment] = None

class Hypothesis(BaseModel):
    id: str
    rank: int
    title: str
    description: str
    supporting_evidence: List[str] = Field(default_factory=list)
    verified_evidence: List[str] = Field(
        default_factory=list,
        description="Direct log lines, line numbers, or code excerpts observed in the input"
    )
    assumptions: List[str] = Field(
        default_factory=list,
        description="Inferred causes or AI/heuristic assumptions not directly proven by logs"
    )
    missing_information: List[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Heuristic or model confidence estimate")
    confidence_basis: str
    confidence_factors: Dict[str, Any] = Field(default_factory=dict)
    is_confirmed: bool = Field(default=False, description="Never marked True without verified ground-truth telemetry")

class CodeContextItem(BaseModel):
    file_path: str
    service: str
    line_start: int
    line_end: int
    code_snippet: str
    relevance_reason: str

class CodeContextResult(BaseModel):
    available: bool
    source_repository: Optional[str] = None
    items: List[CodeContextItem] = Field(default_factory=list)
    search_keywords_used: List[str] = Field(default_factory=list)
    notes: str

class FixCategory(str, Enum):
    IMMEDIATE_MITIGATION = "IMMEDIATE_MITIGATION"
    CONFIGURATION_CHANGE = "CONFIGURATION_CHANGE"
    CODE_PATCH = "CODE_PATCH"
    MONITORING_IMPROVEMENT = "MONITORING_IMPROVEMENT"

class ProposedFix(BaseModel):
    id: str
    category: FixCategory
    title: str
    description: str
    rationale: str
    action_items: List[str] = Field(default_factory=list)
    code_diff: Optional[str] = None
    config_snippet: Optional[str] = None
    verification_steps: List[str] = Field(default_factory=list)
    status_label: str = "Proposed Fix (Requires Verification)"
    requires_human_approval: bool = True

class AgentTrace(BaseModel):
    agent_name: str
    status: str  # "SUCCESS", "SKIPPED", "FAILED"
    execution_time_ms: float
    message: str
    timestamp: str


class AgentHandoffSummary(BaseModel):
    """Structured inter-agent handoff metadata passed through the orchestrator state."""
    from_agent: str
    to_agent: str
    extracted_signals: Dict[str, Any] = Field(default_factory=dict)

class IncidentReport(BaseModel):
    incident_id: str
    report_id: str
    generated_at: str
    title: str
    severity: SeverityLevel
    service: str
    executive_summary: str
    anomaly_detection_details: Dict[str, Any]
    timeline_events: List[Dict[str, Any]]
    evidence_logs: List[LogEntry]
    hypotheses: List[Hypothesis]
    code_context: CodeContextResult
    proposed_fixes: List[ProposedFix]
    uncertainty_notes: str
    next_debugging_steps: List[str]
    agent_traces: List[AgentTrace]
    analysis_mode: str  # "llm" or "fallback_deterministic"

class WorkflowExecutionResponse(BaseModel):
    incident_id: str
    status: str
    agent_traces: List[AgentTrace]
    hypotheses: List[Hypothesis]
    code_context: CodeContextResult
    proposed_fixes: List[ProposedFix]
    report: Optional[IncidentReport] = None
    report_status: str = "GENERATED"  # "GENERATED" or "FAILED"
    report_error: Optional[str] = None
    errors: List[str] = Field(default_factory=list)

class LogUploadResponse(BaseModel):
    batch_id: str
    file_name: str
    total_lines: int
    parsed_logs_count: int
    error_count: int
    warning_count: int
    incidents_detected: int
    incidents: List[Incident] = Field(default_factory=list)

class DashboardSummary(BaseModel):
    total_logs: int
    total_errors: int
    total_warnings: int
    total_info: int
    total_incidents: int
    critical_incidents: int
    high_incidents: int
    medium_incidents: int
    low_incidents: int
    services_detected: List[str]
    is_demo_mode: bool
    active_llm_provider: str
