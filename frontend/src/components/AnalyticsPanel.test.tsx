import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AnalyticsPanel } from './AnalyticsPanel';
import type { AnalyticsSnapshot } from '../types';

const mockAnalytics: AnalyticsSnapshot = {
  service_health: [
    {
      service: 'payment-gateway',
      health_status: 'CRITICAL',
      total_logs: 10,
      error_logs: 4,
      warn_logs: 1,
      incident_count: 1,
      analyzed_count: 1,
      last_seen: '2026-10-19T15:10:19Z',
    },
  ],
  error_frequency: [
    { bucket: '2026-10-19 15:10', errors: 4, warnings: 1, info: 5 },
  ],
  severity_distribution: { CRITICAL: 1, HIGH: 0, MEDIUM: 0, LOW: 0 },
  status_distribution: { ANALYZED: 1 },
};

describe('AnalyticsPanel', () => {
  it('renders error frequency, severity distribution, and service health monitoring', () => {
    render(<AnalyticsPanel analytics={mockAnalytics} />);

    expect(screen.getByText('Error Frequency Timeline')).toBeTruthy();
    expect(screen.getByText('Incident Severity Distribution')).toBeTruthy();
    expect(screen.getByText('Service Health Monitoring')).toBeTruthy();
    expect(screen.getByText('payment-gateway')).toBeTruthy();
    expect(screen.getAllByText('CRITICAL').length).toBeGreaterThanOrEqual(1);
  });
});
