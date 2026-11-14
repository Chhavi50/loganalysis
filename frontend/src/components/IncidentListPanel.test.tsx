import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IncidentListPanel } from './IncidentListPanel';
import type { Incident } from '../types';

describe('IncidentListPanel Component', () => {
  it('renders empty state when no incidents exist', () => {
    render(
      <IncidentListPanel
        incidents={[]}
        onSelectIncident={vi.fn()}
        investigatingId={null}
      />
    );
    expect(screen.getByText('No Incidents Detected')).toBeDefined();
  });

  it('renders incidents and triggers onSelectIncident when clicked', () => {
    const handleSelect = vi.fn();
    const mockIncident: Incident = {
      id: 'inc_test_123',
      title: 'Database Connection Pool Exhaustion',
      service: 'payment-gateway',
      severity: 'CRITICAL',
      status: 'DETECTED',
      created_at: '2026-10-22T10:00:00Z',
      first_seen: '2026-10-22T09:55:00Z',
      last_seen: '2026-10-22T10:00:00Z',
      error_count: 5,
      detection_method: 'HYBRID',
      detection_reason: 'Queue pool limit reached',
      ml_anomaly_score: null,
      ml_model_used: 'Rule-based signature',
      evidence_log_ids: ['log_1', 'log_2'],
      evidence_logs: [],
    };

    render(
      <IncidentListPanel
        incidents={[mockIncident]}
        onSelectIncident={handleSelect}
        investigatingId={null}
      />
    );

    expect(screen.getByText('Database Connection Pool Exhaustion')).toBeDefined();
    expect(screen.getByText('payment-gateway')).toBeDefined();
    expect(screen.getByText('CRITICAL')).toBeDefined();

    const viewDetailsBtn = screen.getByText('View Details');
    fireEvent.click(viewDetailsBtn);
    expect(handleSelect).toHaveBeenCalledWith(mockIncident);
  });
});
