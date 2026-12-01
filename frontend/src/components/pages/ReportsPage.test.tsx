import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ReportsPage } from './ReportsPage';
import type { Incident, IncidentReport } from '../../types';

const mockIncident: Incident = {
  id: 'inc_rep_1',
  title: 'Database Connection Pool Exhaustion',
  service: 'payment-gateway',
  severity: 'CRITICAL',
  status: 'ANALYZED',
  created_at: '2026-10-19T15:10:00Z',
  first_seen: '2026-10-19T15:10:00Z',
  last_seen: '2026-10-19T15:10:15Z',
  error_count: 3,
  detection_method: 'HYBRID',
  detection_reason: 'PoolExhaustedError',
  ml_anomaly_score: null,
  ml_model_used: 'Rule-based',
  evidence_log_ids: [],
  evidence_logs: [],
};

const mockReport: IncidentReport = {
  incident_id: 'inc_rep_1',
  report_id: 'rep_999',
  generated_at: '2026-10-19T15:11:00Z',
  title: mockIncident.title,
  severity: 'CRITICAL',
  service: 'payment-gateway',
  executive_summary: 'Pool exhausted due to burst.',
  anomaly_detection_details: {
    detection_method: 'HYBRID',
    detection_reason: 'PoolExhaustedError',
    ml_anomaly_score: null,
    ml_model_used: 'Rule-based',
    error_count: 3,
  },
  timeline_events: [],
  evidence_logs: [],
  hypotheses: [],
  code_context: {
    available: false,
    source_repository: null,
    items: [],
    search_keywords_used: [],
    notes: 'None',
  },
  proposed_fixes: [],
  uncertainty_notes: 'Heuristic',
  next_debugging_steps: [],
  agent_traces: [],
  analysis_mode: 'fallback_deterministic',
};

describe('ReportsPage', () => {
  it('renders generated reports, supports search filtering, and opens linked incident', () => {
    const onSelectIncident = vi.fn();
    render(
      <ReportsPage
        reports={[mockReport]}
        incidents={[mockIncident]}
        onSelectIncident={onSelectIncident}
        onRetryReport={vi.fn()}
        investigatingId={null}
      />
    );

    expect(screen.getByText('Reports Center')).toBeTruthy();
    expect(screen.getByText('Database Connection Pool Exhaustion')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Open/i }));
    expect(onSelectIncident).toHaveBeenCalledWith(mockIncident);

    fireEvent.change(screen.getByPlaceholderText(/Search reports/i), {
      target: { value: 'nonexistent' },
    });
    expect(screen.getByText(/No generated reports match/i)).toBeTruthy();
  });
});
