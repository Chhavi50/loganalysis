import type {
  DashboardSummary,
  HealthStatus,
  Incident,
  IncidentReport,
  LogEntry,
  LogUploadResponse,
  WorkflowExecutionResponse
} from '../types';

const API_BASE = '/api';

export async function checkHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Backend unreachable');
  return res.json();
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  const res = await fetch(`${API_BASE}/dashboard`);
  if (!res.ok) throw new Error('Failed to load dashboard metrics');
  return res.json();
}

export async function fetchLogs(params?: {
  limit?: number;
  offset?: number;
  severity?: string;
  service?: string;
  search?: string;
}): Promise<{ logs: LogEntry[]; count: number }> {
  const query = new URLSearchParams();
  if (params?.limit) query.set('limit', params.limit.toString());
  if (params?.offset) query.set('offset', params.offset.toString());
  if (params?.severity) query.set('severity', params.severity);
  if (params?.service) query.set('service', params.service);
  if (params?.search) query.set('search', params.search);

  const res = await fetch(`${API_BASE}/logs?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch logs');
  return res.json();
}

export async function uploadLogFile(file: File): Promise<LogUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_BASE}/logs/upload`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Upload failed' }));
    throw new Error(err.detail || 'Upload failed');
  }
  return res.json();
}

export async function loadSampleLog(sampleName: string): Promise<LogUploadResponse> {
  const res = await fetch(`${API_BASE}/logs/sample/${sampleName}`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to load sample log' }));
    throw new Error(err.detail || 'Failed to load sample log');
  }
  return res.json();
}

export async function fetchIncidents(): Promise<Incident[]> {
  const res = await fetch(`${API_BASE}/incidents`);
  if (!res.ok) throw new Error('Failed to fetch incidents');
  return res.json();
}

export async function fetchIncidentDetails(id: string): Promise<Incident> {
  const res = await fetch(`${API_BASE}/incidents/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch incident ${id}`);
  return res.json();
}

export async function runInvestigation(incidentId: string): Promise<WorkflowExecutionResponse> {
  const res = await fetch(`${API_BASE}/incidents/${incidentId}/investigate`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Workflow execution failed' }));
    throw new Error(err.detail || 'Workflow execution failed');
  }
  return res.json();
}

export async function fetchIncidentReport(incidentId: string): Promise<IncidentReport> {
  const res = await fetch(`${API_BASE}/incidents/${incidentId}/report`);
  if (!res.ok) throw new Error('Report not generated yet');
  return res.json();
}

export function getReportDownloadUrl(incidentId: string, format: 'markdown' | 'json'): string {
  return `${API_BASE}/incidents/${incidentId}/report/download?format=${format}`;
}

export async function resetSystemData(): Promise<{ status: string; message: string }> {
  const res = await fetch(`${API_BASE}/reset`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Reset failed');
  return res.json();
}
