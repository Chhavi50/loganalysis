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

export interface LogBatchItem {
  id: string;
  filename: string;
  total_lines: number;
  created_at: string;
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

export interface IncidentAssignment {
  incident_id: string;
  assigned_to_user_id: string;
  assigned_to_name: string;
  assigned_to_email: string;
  assigned_by_user_id?: string | null;
  assigned_at: string;
}

export interface IncidentComment {
  id: string;
  incident_id: string;
  user_id: string;
  author_name: string;
  author_email: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface AssignableUser {
  id: string;
  full_name: string;
  email: string;
}

export interface ServiceHealthScoreItem {
  service_name: string;
  health_score: number;
  health_status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  total_incidents: number;
  critical_incidents: number;
  recent_error_count: number;
  last_incident_timestamp: string | null;
  window_hours: number;
  total_penalty: number;
  severity_breakdown: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
  penalty_breakdown: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
  affecting_incidents: Array<{
    id: string;
    title: string;
    severity: string;
    status: string;
    penalty_points: number;
    created_at: string;
  }>;
  explanation: string;
  suggested_actions: string[];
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
  assignment?: IncidentAssignment | null;
}

export interface Hypothesis {
  id: string;
  rank: number;
  title: string;
  description: string;
  supporting_evidence: string[];
  verified_evidence?: string[];
  assumptions?: string[];
  missing_information: string[];
  confidence_score: number;
  confidence_basis: string;
  confidence_factors?: Record<string, unknown>;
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
  report_status?: 'GENERATED' | 'FAILED';
  report_error?: string | null;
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

export interface EndpointMetric {
  endpoint: string;
  count: number;
  errors: number;
  avg_ms: number;
  max_ms: number;
}

export interface AgentMetric {
  agent_name: string;
  executions: number;
  successes: number;
  failures: number;
  avg_ms: number;
  last_ms: number;
}

export interface TraceSpan {
  trace_id: string;
  span_id: string;
  parent_span_id: string | null;
  name: string;
  status: string;
  duration_ms: number;
  timestamp: string;
  attributes: Record<string, string>;
}

export interface ObservabilitySnapshot {
  uptime_seconds: number;
  api_metrics: {
    total_requests: number;
    error_requests: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    endpoints: EndpointMetric[];
  };
  agent_metrics: AgentMetric[];
  counters: {
    total_agent_failures: number;
    total_retries: number;
    llm_calls: number;
    llm_failures: number;
    llm_fallbacks: number;
  };
  recent_traces: TraceSpan[];
  prometheus_endpoint: string;
}

export interface ServiceHealthItem {
  service: string;
  health_status: 'CRITICAL' | 'DEGRADED' | 'HEALTHY';
  total_logs: number;
  error_logs: number;
  warn_logs: number;
  incident_count: number;
  analyzed_count: number;
  last_seen: string | null;
}

export interface ErrorFrequencyPoint {
  bucket: string;
  errors: number;
  warnings: number;
  info: number;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
  updated_at: string;
}

export type SecurityAlertStatus = 'New' | 'Investigating' | 'Resolved' | 'False Positive';

export interface SecurityAlert {
  id: string;
  user_id?: string | null;
  batch_id?: string | null;
  category: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  timestamp: string;
  source_ip: string | null;
  service: string;
  sanitized_evidence: string;
  detection_rule: string;
  explanation: string;
  recommended_steps: string[];
  status: SecurityAlertStatus;
  created_at: string;
  updated_at: string;
}

export interface SecuritySummary {
  total_alerts: number;
  critical_alerts: number;
  high_alerts: number;
  suspicious_ip_count: number;
  suspicious_ips: string[];
  category_distribution: Record<string, number>;
  status_distribution: Record<string, number>;
  severity_distribution: Record<string, number>;
  trends: Array<{ bucket: string; count: number }>;
  recent_events: SecurityAlert[];
}

export interface AnalyticsSnapshot {
  service_health: ServiceHealthItem[];
  error_frequency: ErrorFrequencyPoint[];
  severity_distribution: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
  status_distribution: Record<string, number>;
}
