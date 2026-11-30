import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ObservabilityPanel } from './ObservabilityPanel';
import type { ObservabilitySnapshot } from '../types';

const mockTelemetry: ObservabilitySnapshot = {
  uptime_seconds: 120.5,
  api_metrics: {
    total_requests: 14,
    error_requests: 1,
    avg_latency_ms: 12.4,
    p95_latency_ms: 28.1,
    endpoints: [
      { endpoint: 'GET /api/health', count: 5, errors: 0, avg_ms: 2.1, max_ms: 4.0 },
    ],
  },
  agent_metrics: [
    {
      agent_name: 'Log Ingestion Agent',
      executions: 2,
      successes: 2,
      failures: 0,
      avg_ms: 8.5,
      last_ms: 9.0,
    },
  ],
  counters: {
    total_agent_failures: 0,
    total_retries: 1,
    llm_calls: 2,
    llm_failures: 1,
    llm_fallbacks: 1,
  },
  recent_traces: [
    {
      trace_id: 'abcdef1234567890abcdef1234567890',
      span_id: '1234567890abcdef',
      parent_span_id: null,
      name: 'workflow.ingest_and_detect',
      status: 'OK',
      duration_ms: 15.2,
      timestamp: '2026-11-25T10:00:00Z',
      attributes: {},
    },
  ],
  prometheus_endpoint: '/metrics',
};

describe('ObservabilityPanel', () => {
  it('renders telemetry summary badges and expands to show agent & trace details', () => {
    render(<ObservabilityPanel telemetry={mockTelemetry} />);

    expect(screen.getByText('Platform Observability & Telemetry')).toBeTruthy();
    expect(screen.getByText(/Avg API: 12.4ms/)).toBeTruthy();
    expect(screen.getByText(/Retries: 1/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('Log Ingestion Agent')).toBeTruthy();
    expect(screen.getByText('workflow.ingest_and_detect')).toBeTruthy();
  });
});
