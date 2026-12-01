import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SecurityCenterPage } from './SecurityCenterPage';
import type { SecurityAlert, SecuritySummary } from '../../types';

const mockAlert: SecurityAlert = {
  id: 'sec_1',
  category: 'SQL Injection',
  severity: 'CRITICAL',
  timestamp: '2026-12-01T10:01:00Z',
  source_ip: '10.0.0.9',
  service: 'api-gateway',
  sanitized_evidence: 'GET /users?id=1 UNION SELECT * FROM users',
  detection_rule: 'SEC-SQLI-001',
  explanation: 'Detected SQL injection pattern (Indicator only — requires analyst verification).',
  recommended_steps: ['Inspect target endpoint for parameterized SQL queries.'],
  status: 'New',
  created_at: '2026-12-01T10:01:00Z',
  updated_at: '2026-12-01T10:01:00Z',
};

const mockSummary: SecuritySummary = {
  total_alerts: 1,
  critical_alerts: 1,
  high_alerts: 0,
  suspicious_ip_count: 1,
  suspicious_ips: ['10.0.0.9'],
  category_distribution: { 'SQL Injection': 1 },
  status_distribution: { New: 1, Investigating: 0, Resolved: 0, 'False Positive': 0 },
  severity_distribution: { CRITICAL: 1, HIGH: 0, MEDIUM: 0, LOW: 0 },
  trends: [{ bucket: '2026-12-01 10:01', count: 1 }],
  recent_events: [mockAlert],
};

describe('SecurityCenterPage', () => {
  it('renders SOC metrics, alerts, detail modal, and updates alert status', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(undefined);
    render(
      <SecurityCenterPage
        summary={mockSummary}
        alerts={[mockAlert]}
        onStatusChange={onStatusChange}
      />
    );

    expect(screen.getByText('Security Operations Center (SOC)')).toBeTruthy();
    expect(screen.getByText('SEC-SQLI-001')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Status for sec_1'), {
      target: { value: 'Investigating' },
    });
    expect(onStatusChange).toHaveBeenCalledWith('sec_1', 'Investigating');

    fireEvent.click(screen.getByText('SEC-SQLI-001'));
    expect(screen.getByText(/Why Flagged/i)).toBeTruthy();
    expect(screen.getByText(/Inspect target endpoint/i)).toBeTruthy();
  });
});
