import type {
  DashboardSummary,
  HealthStatus,
  Incident,
  IncidentAssignment,
  IncidentComment,
  IncidentReport,
  LogBatchItem,
  LogEntry,
  LogUploadResponse,
  ObservabilitySnapshot,
  AnalyticsSnapshot,
  AssignableUser,
  SecurityAlert,
  SecurityAlertStatus,
  SecuritySummary,
  ServiceHealthScoreItem,
  UserProfile,
  WorkflowExecutionResponse
} from '../types';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').trim();
const API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export class UnauthorizedError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, {
    ...init,
    credentials: 'include',
  });
  if (res.status === 401) {
    throw new UnauthorizedError('Session expired or authentication required.');
  }
  return res;
}

// ---------------------------------------------------------------------------
// Authentication & Profile API
// ---------------------------------------------------------------------------

export async function fetchCurrentUser(): Promise<UserProfile> {
  const res = await fetch(`${API_BASE}/auth/me`, { credentials: 'include' });
  if (!res.ok) throw new UnauthorizedError('Not authenticated');
  const data = await res.json();
  return data.user;
}

export async function loginUser(payload: {
  email: string;
  password: string;
  remember_me: boolean;
}): Promise<UserProfile> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Login failed' }));
    throw new Error(err.detail || 'Invalid email or password');
  }
  const data = await res.json();
  return data.user;
}

export async function registerUser(payload: {
  full_name: string;
  email: string;
  password: string;
  accept_terms: boolean;
}): Promise<UserProfile> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Registration failed' }));
    const detail = Array.isArray(err.detail) ? err.detail[0]?.msg : err.detail;
    throw new Error(detail || 'Registration failed');
  }
  const data = await res.json();
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
}

export async function updateUserProfile(fullName: string): Promise<UserProfile> {
  const res = await apiFetch(`${API_BASE}/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: fullName }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Profile update failed' }));
    throw new Error(err.detail || 'Profile update failed');
  }
  const data = await res.json();
  return data.user;
}

export async function changeUserPassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<void> {
  const res = await apiFetch(`${API_BASE}/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Password change failed' }));
    const detail = Array.isArray(err.detail) ? err.detail[0]?.msg : err.detail;
    throw new Error(detail || 'Password change failed');
  }
}

export async function requestPasswordReset(email: string): Promise<{
  message: string;
  email_delivery_configured: boolean;
  configuration_note: string | null;
}> {
  const res = await fetch(`${API_BASE}/auth/forgot-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw new Error('Failed to process password reset request');
  return res.json();
}

export async function confirmPasswordReset(payload: {
  token: string;
  new_password: string;
}): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Reset failed' }));
    const detail = Array.isArray(err.detail) ? err.detail[0]?.msg : err.detail;
    throw new Error(detail || 'Password reset failed');
  }
  return res.json();
}

// ---------------------------------------------------------------------------
// Core Platform API (Cookie-Authenticated)
// ---------------------------------------------------------------------------

export async function checkHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`, { credentials: 'include' });
  if (!res.ok) throw new Error('Backend unreachable');
  return res.json();
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  const res = await apiFetch(`${API_BASE}/dashboard`);
  if (!res.ok) throw new Error('Failed to load dashboard metrics');
  return res.json();
}

export async function fetchBatches(): Promise<LogBatchItem[]> {
  const res = await apiFetch(`${API_BASE}/batches`);
  if (!res.ok) throw new Error('Failed to fetch upload history');
  const data = await res.json();
  return data.batches || [];
}

export async function fetchLogs(params?: {
  limit?: number;
  offset?: number;
  severity?: string;
  service?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}): Promise<{ logs: LogEntry[]; count: number }> {
  const query = new URLSearchParams();
  if (params?.limit) query.set('limit', params.limit.toString());
  if (params?.offset) query.set('offset', params.offset.toString());
  if (params?.severity) query.set('severity', params.severity);
  if (params?.service) query.set('service', params.service);
  if (params?.search) query.set('search', params.search);
  if (params?.start_date) query.set('start_date', params.start_date);
  if (params?.end_date) query.set('end_date', params.end_date);

  const res = await apiFetch(`${API_BASE}/logs?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch logs');
  return res.json();
}

export async function uploadLogFile(file: File): Promise<LogUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await apiFetch(`${API_BASE}/logs/upload`, {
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
  const res = await apiFetch(`${API_BASE}/logs/sample/${sampleName}`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to load sample log' }));
    throw new Error(err.detail || 'Failed to load sample log');
  }
  return res.json();
}

export async function fetchIncidents(): Promise<Incident[]> {
  const res = await apiFetch(`${API_BASE}/incidents`);
  if (!res.ok) throw new Error('Failed to fetch incidents');
  return res.json();
}

export async function fetchIncidentDetails(id: string): Promise<Incident> {
  const res = await apiFetch(`${API_BASE}/incidents/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch incident ${id}`);
  return res.json();
}

export async function runInvestigation(incidentId: string): Promise<WorkflowExecutionResponse> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/investigate`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Workflow execution failed' }));
    throw new Error(err.detail || 'Workflow execution failed');
  }
  return res.json();
}

export async function fetchIncidentReport(incidentId: string): Promise<IncidentReport> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/report`);
  if (!res.ok) throw new Error('Report not generated yet');
  return res.json();
}

export async function fetchReports(): Promise<IncidentReport[]> {
  const res = await apiFetch(`${API_BASE}/reports`);
  if (!res.ok) throw new Error('Failed to fetch reports');
  return res.json();
}

export async function retryIncidentReport(incidentId: string): Promise<WorkflowExecutionResponse> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/report/retry`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Report retry failed' }));
    throw new Error(err.detail || 'Report retry failed');
  }
  return res.json();
}

export function getReportDownloadUrl(incidentId: string, format: 'markdown' | 'json'): string {
  return `${API_BASE}/incidents/${incidentId}/report/download?format=${format}`;
}

export async function fetchAnalytics(): Promise<AnalyticsSnapshot> {
  const res = await apiFetch(`${API_BASE}/analytics`);
  if (!res.ok) throw new Error('Failed to load analytics');
  return res.json();
}

export async function fetchObservability(): Promise<ObservabilitySnapshot> {
  const res = await apiFetch(`${API_BASE}/observability`);
  if (!res.ok) throw new Error('Failed to load observability metrics');
  return res.json();
}

export async function resetSystemData(): Promise<{ status: string; message: string }> {
  const res = await apiFetch(`${API_BASE}/reset`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Reset failed');
  return res.json();
}

// ---------------------------------------------------------------------------
// Collaboration (Assignment & Comments) & Service Health Score APIs
// ---------------------------------------------------------------------------

export async function fetchAssignableUsers(): Promise<AssignableUser[]> {
  const res = await apiFetch(`${API_BASE}/users`);
  if (!res.ok) throw new Error('Failed to load users');
  const data = await res.json();
  return data.users || [];
}

export async function assignIncident(
  incidentId: string,
  assignedToUserId: string
): Promise<IncidentAssignment> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assigned_to_user_id: assignedToUserId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Assignment failed' }));
    throw new Error(err.detail || 'Assignment failed');
  }
  return res.json();
}

export async function unassignIncident(incidentId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/assign`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to remove assignment');
}

export async function fetchIncidentComments(incidentId: string): Promise<IncidentComment[]> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/comments`);
  if (!res.ok) throw new Error('Failed to load comments');
  return res.json();
}

export async function addIncidentComment(
  incidentId: string,
  content: string
): Promise<IncidentComment> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to post comment' }));
    throw new Error(err.detail || 'Failed to post comment');
  }
  return res.json();
}

export async function editIncidentComment(
  incidentId: string,
  commentId: string,
  content: string
): Promise<IncidentComment> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/comments/${commentId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to update comment' }));
    throw new Error(err.detail || 'Failed to update comment');
  }
  return res.json();
}

export async function deleteIncidentComment(incidentId: string, commentId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/incidents/${incidentId}/comments/${commentId}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to delete comment' }));
    throw new Error(err.detail || 'Failed to delete comment');
  }
}

export async function fetchServicesHealth(): Promise<ServiceHealthScoreItem[]> {
  const res = await apiFetch(`${API_BASE}/services/health`);
  if (!res.ok) throw new Error('Failed to load service health');
  const data = await res.json();
  return data.services || [];
}

export async function fetchServiceHealthDetail(serviceName: string): Promise<ServiceHealthScoreItem> {
  const res = await apiFetch(`${API_BASE}/services/${encodeURIComponent(serviceName)}/health`);
  if (!res.ok) throw new Error(`Failed to load health for ${serviceName}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Security Center APIs
// ---------------------------------------------------------------------------

export async function fetchSecuritySummary(): Promise<SecuritySummary> {
  const res = await apiFetch(`${API_BASE}/security/summary`);
  if (!res.ok) throw new Error('Failed to load security summary');
  return res.json();
}

export async function fetchSecurityAlerts(params?: {
  severity?: string;
  category?: string;
  status?: string;
  search?: string;
}): Promise<SecurityAlert[]> {
  const query = new URLSearchParams();
  if (params?.severity && params.severity !== 'ALL') query.set('severity', params.severity);
  if (params?.category && params.category !== 'ALL') query.set('category', params.category);
  if (params?.status && params.status !== 'ALL') query.set('status', params.status);
  if (params?.search) query.set('search', params.search);

  const res = await apiFetch(`${API_BASE}/security/alerts?${query.toString()}`);
  if (!res.ok) throw new Error('Failed to load security alerts');
  const data = await res.json();
  return data.alerts || [];
}

export async function updateSecurityAlertStatus(
  alertId: string,
  status: SecurityAlertStatus
): Promise<SecurityAlert> {
  const res = await apiFetch(`${API_BASE}/security/alerts/${alertId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error('Failed to update alert status');
  return res.json();
}

export function getSecurityReportDownloadUrl(format: 'markdown' | 'json'): string {
  return `${API_BASE}/security/report/download?format=${format}`;
}
