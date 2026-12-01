import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ServiceHealthPanel } from './ServiceHealthPanel';
import type { ServiceHealthScoreItem } from '../types';

const mockServices: ServiceHealthScoreItem[] = [
  {
    service_name: 'payment-gateway',
    health_score: 70,
    health_status: 'DEGRADED',
    total_incidents: 2,
    critical_incidents: 1,
    recent_error_count: 5,
    last_incident_timestamp: '2026-10-19T15:10:19Z',
    window_hours: 24,
    total_penalty: 30,
    severity_breakdown: { CRITICAL: 1, HIGH: 1, MEDIUM: 0, LOW: 0 },
    penalty_breakdown: { CRITICAL: 20, HIGH: 10, MEDIUM: 0, LOW: 0 },
    affecting_incidents: [
      {
        id: 'inc_1',
        title: 'Database Connection Pool Exhaustion',
        severity: 'CRITICAL',
        status: 'DETECTED',
        penalty_points: 20,
        created_at: '2026-10-19T15:10:00Z',
      },
    ],
    explanation: 'Score started at 100 and decreased by 30 points due to 1 CRITICAL (-20 pts), 1 HIGH (-10 pts) within the last 24h.',
    suggested_actions: ['Prioritize investigating 1 CRITICAL incident(s) in payment-gateway.'],
  },
];

describe('ServiceHealthPanel', () => {
  it('renders loading state when services are empty and loading', () => {
    render(<ServiceHealthPanel services={[]} loading={true} />);
    expect(screen.getByText(/Loading service health scores/i)).toBeTruthy();
  });

  it('renders service health cards and opens explanation detail modal on click', () => {
    render(<ServiceHealthPanel services={mockServices} />);

    expect(screen.getByText('Service Health Scores')).toBeTruthy();
    expect(screen.getByText('payment-gateway')).toBeTruthy();
    expect(screen.getByText('DEGRADED')).toBeTruthy();
    expect(screen.getByText('70')).toBeTruthy();

    fireEvent.click(screen.getByText('payment-gateway'));

    expect(screen.getByText(/Why Score Changed/i)).toBeTruthy();
    expect(screen.getByText(/decreased by 30 points/i)).toBeTruthy();
    expect(screen.getByText('Database Connection Pool Exhaustion')).toBeTruthy();
    expect(screen.getByText(/Prioritize investigating 1 CRITICAL/i)).toBeTruthy();
  });
});
