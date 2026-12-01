import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { IncidentDetailModal } from './IncidentDetailModal';
import type { Incident, IncidentReport } from '../types';

const mockIncident: Incident = {
  id: 'inc_modal_1',
  title: 'Database Connection Pool Exhaustion',
  service: 'payment-gateway',
  severity: 'CRITICAL',
  status: 'ANALYZED',
  created_at: '2026-10-19T15:10:00Z',
  first_seen: '2026-10-19T15:10:00Z',
  last_seen: '2026-10-19T15:10:15Z',
  error_count: 3,
  detection_method: 'HYBRID',
  detection_reason: 'PoolExhaustedError threshold exceeded',
  ml_anomaly_score: null,
  ml_model_used: 'Rule-based',
  evidence_log_ids: ['log_1'],
  evidence_logs: [
    {
      id: 'log_1',
      timestamp: '2026-10-19T15:10:12Z',
      severity: 'ERROR',
      service: 'payment-gateway',
      message: 'PoolExhaustedError: timeout',
      raw_log: '2026-10-19T15:10:12Z [ERROR] [payment-gateway] PoolExhaustedError: timeout',
      line_number: 1,
      metadata: {},
    },
  ],
};

const mockReport: IncidentReport = {
  incident_id: 'inc_modal_1',
  report_id: 'rep_1',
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
  timeline_events: [
    {
      timestamp: '2026-10-19T15:10:12Z',
      event: 'PoolExhaustedError',
      service: 'payment-gateway',
      severity: 'ERROR',
    },
  ],
  evidence_logs: mockIncident.evidence_logs,
  hypotheses: [
    {
      id: 'hyp_1',
      rank: 1,
      title: 'Connection Pool Starvation',
      description: 'Concurrency exceeded pool capacity.',
      supporting_evidence: ['PoolExhaustedError observed'],
      verified_evidence: ['PoolExhaustedError: timeout'],
      assumptions: ['Assumes burst traffic or unclosed connections'],
      missing_information: ['pg_stat_activity metrics'],
      confidence_score: 0.88,
      confidence_basis: 'Base signature + evidence volume',
      is_confirmed: false,
    },
  ],
  code_context: {
    available: false,
    source_repository: null,
    items: [],
    search_keywords_used: [],
    notes: 'None',
  },
  proposed_fixes: [
    {
      id: 'fix_1',
      category: 'CONFIGURATION_CHANGE',
      title: 'Increase Pool Size',
      description: 'Raise max connections to 50.',
      rationale: 'Handles bursts',
      action_items: ['Set DB_MAX_CONNECTIONS=50'],
      verification_steps: ['Load test staging'],
      status_label: 'Proposed Fix (Requires Verification)',
      requires_human_approval: true,
    },
  ],
  uncertainty_notes: 'Heuristic estimate only.',
  next_debugging_steps: ['Check pg_stat_activity'],
  agent_traces: [
    {
      agent_name: 'Root Cause Analysis Agent',
      status: 'SUCCESS',
      execution_time_ms: 12.5,
      message: 'Completed',
      timestamp: '2026-10-19T15:11:00Z',
    },
  ],
  analysis_mode: 'gemini',
};

describe('IncidentDetailModal', () => {
  it('displays verified evidence vs assumptions, confidence bar, LLM engine badge, and agent timeline', () => {
    const onClose = vi.fn();
    const onInvestigate = vi.fn();

    render(
      <IncidentDetailModal
        incident={mockIncident}
        report={mockReport}
        workflowResult={null}
        isOpen={true}
        onClose={onClose}
        onInvestigate={onInvestigate}
        investigating={false}
      />
    );

    expect(screen.getByText(/External LLM \(GEMINI\)/)).toBeTruthy();

    // Switch to Analysis & Fixes tab
    fireEvent.click(screen.getByText(/3\. Analysis & Fixes/));
    expect(screen.getByText(/Verified Log \/ Code Evidence/)).toBeTruthy();
    expect(screen.getByText(/AI \/ Heuristic Assumptions/)).toBeTruthy();
    expect(screen.getByText(/Confidence: 88%/)).toBeTruthy();

    // Switch to Timeline tab
    fireEvent.click(screen.getByText(/4\. Timeline/));
    expect(screen.getByText('Agent-by-Agent Execution Timeline')).toBeTruthy();
    expect(screen.getByText(/01\. Root Cause Analysis Agent/)).toBeTruthy();
  });

  it('supports assignment selection and comments tab submission', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/comments') && (!init || init.method === undefined || init.method === 'GET')) {
        return new Response(
          JSON.stringify([
            {
              id: 'cmt_1',
              incident_id: 'inc_modal_1',
              user_id: 'usr_1',
              author_name: 'Alice SRE',
              author_email: 'alice@example.com',
              content: 'Initial triage note',
              created_at: '2026-10-19T15:12:00Z',
              updated_at: '2026-10-19T15:12:00Z',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/comments') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'cmt_2',
            incident_id: 'inc_modal_1',
            user_id: 'usr_1',
            author_name: 'Alice SRE',
            author_email: 'alice@example.com',
            content: 'Follow-up action taken',
            created_at: '2026-10-19T15:15:00Z',
            updated_at: '2026-10-19T15:15:00Z',
          }),
          { status: 201 }
        );
      }
      return new Response('{}', { status: 200 });
    });

    const onAssign = vi.fn().mockResolvedValue(undefined);
    render(
      <IncidentDetailModal
        incident={mockIncident}
        report={mockReport}
        workflowResult={null}
        isOpen={true}
        onClose={vi.fn()}
        onInvestigate={vi.fn()}
        investigating={false}
        assignableUsers={[{ id: 'usr_1', full_name: 'Alice SRE', email: 'alice@example.com' }]}
        currentUserId="usr_1"
        onAssign={onAssign}
      />
    );

    expect(screen.getByText('Unassigned')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Assign incident to user'), { target: { value: 'usr_1' } });
    expect(onAssign).toHaveBeenCalledWith('inc_modal_1', 'usr_1');

    // Switch to Comments tab
    fireEvent.click(screen.getByText(/6\. Comments/));
    expect(await screen.findByText('Initial triage note')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Add a comment'), { target: { value: 'Follow-up action taken' } });
    fireEvent.click(screen.getByRole('button', { name: /Post Comment/i }));
    expect(await screen.findByText('Follow-up action taken')).toBeTruthy();
  });
});
