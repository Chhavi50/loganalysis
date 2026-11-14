import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetricsCards } from './MetricsCards';
import type { DashboardSummary } from '../types';

describe('MetricsCards Component', () => {
  it('renders zero state cleanly when summary is null', () => {
    render(<MetricsCards summary={null} />);
    expect(screen.getByText('Total Logs Processed')).toBeDefined();
    expect(screen.getByText('Error Count')).toBeDefined();
    expect(screen.getByText('Warning Count')).toBeDefined();
    expect(screen.getByText('Open Incidents')).toBeDefined();
  });

  it('renders calculated 4 summary metrics correctly from backend data', () => {
    const mockSummary: DashboardSummary = {
      total_logs: 1250,
      total_errors: 42,
      total_warnings: 15,
      total_info: 1193,
      total_incidents: 3,
      critical_incidents: 1,
      high_incidents: 1,
      medium_incidents: 1,
      low_incidents: 0,
      services_detected: ['order-service', 'payment-gateway'],
      is_demo_mode: false,
      active_llm_provider: 'none',
    };

    render(<MetricsCards summary={mockSummary} />);
    expect(screen.getByText('1,250')).toBeDefined();
    expect(screen.getByText('42')).toBeDefined();
    expect(screen.getByText('15')).toBeDefined();
    expect(screen.getByText('3')).toBeDefined();
  });
});
