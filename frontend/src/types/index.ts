export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'WARNING' | 'ERROR' | 'CRITICAL' | 'FATAL' | 'UNKNOWN';
export type IncidentStatus = 'DETECTED' | 'INVESTIGATING' | 'ANALYZED' | 'RESOLVED';

export interface HealthStatus {
  status: string;
  app_name: string;
  version: string;
  environment: string;
  llm_provider: string;
  max_upload_size_mb: number;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  severity: LogLevel;
  service: string;
  message: string;
  raw_log: string;
  line_number: number;
  metadata: Record<string, any>;
}

export interface Incident {
  id: string;
  title: string;
  service: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  created_at: string;
  first_seen: string;
  last_seen: string;
  error_count: number;
  detection_method: string;
  detection_reason: string;
  ml_anomaly_score: number | null;
  ml_model_used: string;
  evidence_log_ids: string[];
  evidence_logs: LogEntry[];
}

export interface Hypothesis {
  id: string;
  rank: number;
  title: string;
  description: string;
  supporting_evidence: string[];
  missing_information: string[];
  confidence_score: number;
  confidence_basis: string;
  is_confirmed: boolean;
}

export interface CodeContextItem {
  file_path: string;
  service: string;
  line_start: number;
  line_end: number;
  code_snippet: string;
  relevance_reason: string;
}

export interface CodeContextResult {
  available: boolean;
  source_repository: string | null;
  items: CodeContextItem[];
  search_keywords_used: string[];
  notes: string;
}

export interface ProposedFix {
  id: string;
  category: 'IMMEDIATE_MITIGATION' | 'CONFIGURATION_CHANGE' | 'CODE_PATCH' | 'MONITORING_IMPROVEMENT';
  title: string;
  description: string;
  rationale: string;
  action_items: string[];
  code_diff?: string | null;
  config_snippet?: string | null;
  verification_steps: string[];
  status_label: string;
  requires_human_approval: boolean;
}

export interface AgentTrace {
  agent_name: string;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  execution_time_ms: number;
  message: string;
  timestamp: string;
}

export interface IncidentReport {
  incident_id: string;
  report_id: string;
  generated_at: string;
  title: string;
  severity: SeverityLevel;
  service: string;
  executive_summary: string;
  anomaly_detection_details: {
    detection_method: string;
    detection_reason: string;
    ml_anomaly_score: number | null;
    ml_model_used: string;
    error_count: number;
  };
  timeline_events: Array<{
    timestamp: string;
    event: string;
    service: string;
    severity: string;
  }>;
  evidence_logs: LogEntry[];
  hypotheses: Hypothesis[];
  code_context: CodeContextResult;
  proposed_fixes: ProposedFix[];
  uncertainty_notes: string;
  next_debugging_steps: string[];
  agent_traces: AgentTrace[];
  analysis_mode: string;
}

export interface DashboardSummary {
  total_logs: number;
  total_errors: number;
  total_warnings: number;
  total_info: number;
  total_incidents: number;
  critical_incidents: number;
  high_incidents: number;
  medium_incidents: number;
  low_incidents: number;
  services_detected: string[];
  is_demo_mode: boolean;
  active_llm_provider: string;
}

export interface WorkflowExecutionResponse {
  incident_id: string;
  status: string;
  agent_traces: AgentTrace[];
  hypotheses: Hypothesis[];
  code_context: CodeContextResult;
  proposed_fixes: ProposedFix[];
  report: IncidentReport | null;
  errors: string[];
}

export interface LogUploadResponse {
  batch_id: string;
  file_name: string;
  total_lines: number;
  parsed_logs_count: number;
  error_count: number;
  warning_count: number;
  incidents_detected: number;
  incidents: Incident[];
}
