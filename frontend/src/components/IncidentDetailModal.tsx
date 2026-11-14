import React, { useState, useEffect } from 'react';
import {
  X,
  Cpu,
  Download,
  CheckCircle2,
  Clock,
  Terminal,
  FileCode,
  Wrench,
  Search,
  Copy,
  Check,
  ShieldAlert,
  Layers,
  HelpCircle,
  Loader2,
} from 'lucide-react';
import type {
  Incident,
  IncidentReport,
  WorkflowExecutionResponse,
  AgentTrace,
  ProposedFix,
  Hypothesis,
  SeverityLevel,
} from '../types';
import { getReportDownloadUrl } from '../services/api';

interface IncidentDetailModalProps {
  incident: Incident | null;
  report: IncidentReport | null;
  workflowResult: WorkflowExecutionResponse | null;
  isOpen: boolean;
  onClose: () => void;
  onInvestigate: (incident: Incident) => void;
  investigating: boolean;
}

export const IncidentDetailModal: React.FC<IncidentDetailModalProps> = ({
  incident,
  report,
  workflowResult,
  isOpen,
  onClose,
  onInvestigate,
  investigating,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'evidence' | 'fixes' | 'timeline'>('overview');
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !incident) return null;

  const hypotheses: Hypothesis[] = report?.hypotheses || workflowResult?.hypotheses || [];
  const codeContext = report?.code_context || workflowResult?.code_context;
  const proposedFixes: ProposedFix[] = report?.proposed_fixes || workflowResult?.proposed_fixes || [];
  const traces: AgentTrace[] = report?.agent_traces || workflowResult?.agent_traces || [];
  const timeline = report?.timeline_events || [];

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getSeverityBadge = (severity: SeverityLevel) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-950/80 text-rose-300 border-rose-800/80';
      case 'HIGH':
        return 'bg-orange-950/80 text-orange-300 border-orange-800/80';
      case 'MEDIUM':
        return 'bg-amber-950/80 text-amber-300 border-amber-800/80';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  // 6 Conceptual Stages according to Section 3.E
  const workflowStages = [
    { id: 'ingestion', name: 'Log Ingestion', completed: true, status: 'Completed' },
    { id: 'detection', name: 'Anomaly Detection', completed: true, status: 'Completed' },
    { id: 'code_context', name: 'Code Context', agentKey: 'Code Context' },
    { id: 'rca', name: 'Root Cause Analysis', agentKey: 'Root Cause' },
    { id: 'solution_gen', name: 'Solution Generation', agentKey: 'Solution' },
    { id: 'reporting', name: 'Reporting', agentKey: 'Reporting' },
  ];

  const getStageStatus = (stage: (typeof workflowStages)[0]) => {
    if (stage.completed) return { status: 'Completed', label: 'Completed', time: null };

    const trace = traces.find((t) => t.agent_name.toLowerCase().includes(stage.agentKey!.toLowerCase()));

    if (investigating && !trace) {
      return { status: 'Running', label: 'Running...', time: null };
    }
    if (trace) {
      if (trace.status === 'SUCCESS') {
        return { status: 'Completed', label: 'Completed', time: `${Math.round(trace.execution_time_ms)}ms` };
      }
      return { status: 'Failed', label: 'Failed', time: null };
    }
    return { status: 'Pending', label: 'Pending', time: null };
  };

  const filteredEvidenceLogs = (incident.evidence_logs || []).filter((log) => {
    if (!evidenceSearch.trim()) return true;
    const q = evidenceSearch.toLowerCase();
    return (
      log.raw_log.toLowerCase().includes(q) ||
      log.service.toLowerCase().includes(q) ||
      log.severity.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl text-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 bg-slate-900/95 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border font-mono ${getSeverityBadge(
                    incident.severity
                  )}`}
                >
                  {incident.severity}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono border border-slate-700">
                  svc: {incident.service}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono border border-slate-700">
                  id: {incident.id}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-mono border border-slate-700">
                  status: {incident.status}
                </span>
              </div>
              <h2 className="text-base font-bold text-white tracking-tight truncate">
                {incident.title}
              </h2>
            </div>

            {/* Actions: Run Analysis, Export MD, Export JSON, Close */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => onInvestigate(incident)}
                disabled={investigating}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-sm transition disabled:opacity-50"
              >
                {investigating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Cpu className="w-3.5 h-3.5" />
                    <span>{report ? 'Re-Run Analysis' : 'Run Multi-Agent Analysis'}</span>
                  </>
                )}
              </button>

              {report && (
                <>
                  <a
                    href={getReportDownloadUrl(incident.id, 'markdown')}
                    download={`incident_report_${incident.id}.md`}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
                    title="Export Markdown Report"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="hidden sm:inline">Export .MD</span>
                  </a>

                  <a
                    href={getReportDownloadUrl(incident.id, 'json')}
                    download={`incident_report_${incident.id}.json`}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
                    title="Export JSON Report"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span className="hidden sm:inline">Export JSON</span>
                  </a>
                </>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Agent Workflow Stepper (Section 3.E) */}
        <div className="px-5 py-3 bg-slate-950/70 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>Multi-Agent Workflow Stages</span>
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Engine:{' '}
              {report?.analysis_mode === 'llm'
                ? 'External LLM'
                : 'Rule-Based / Statistical Heuristic (Offline Fallback)'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {workflowStages.map((stage, idx) => {
              const stateInfo = getStageStatus(stage);
              const isDone = stateInfo.status === 'Completed';
              const isRunning = stateInfo.status === 'Running';

              return (
                <div
                  key={stage.id}
                  className={`p-2 rounded-lg border text-left text-xs transition ${
                    isDone
                      ? 'bg-slate-900 border-emerald-800/60 text-slate-200'
                      : isRunning
                      ? 'bg-cyan-950/40 border-cyan-800/80 text-cyan-300 animate-pulse'
                      : 'bg-slate-950/40 border-slate-800/80 text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                    <span className="text-slate-400">0{idx + 1}</span>
                    {isDone ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : isRunning ? (
                      <Loader2 className="w-3 h-3 text-cyan-400 animate-spin" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
                    )}
                  </div>
                  <div className="font-medium truncate text-[11px]">{stage.name}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {stateInfo.time || stateInfo.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detail Tabs Bar */}
        <div className="flex items-center gap-1 px-5 border-b border-slate-800 bg-slate-900/80 flex-shrink-0 overflow-x-auto">
          {[
            { id: 'overview', label: '1. Overview', icon: HelpCircle },
            { id: 'evidence', label: `2. Evidence (${incident.evidence_logs?.length || 0})`, icon: Terminal },
            { id: 'fixes', label: `3. Analysis & Fixes (${proposedFixes.length})`, icon: Wrench },
            { id: 'timeline', label: '4. Timeline', icon: Clock },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                  isActive
                    ? 'border-cyan-400 text-cyan-300 font-semibold bg-slate-800/40'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content Body (Scrollable) */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* Executive Summary */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Executive Summary
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {report?.executive_summary ||
                    `Incident "${incident.title}" was isolated in service "${incident.service}" with ${incident.severity} severity based on ${incident.error_count} correlated anomalous log entries. Run Multi-Agent Analysis to generate root cause hypotheses and recommended operator fixes.`}
                </p>
              </div>

              {/* Probable Root Cause & Confidence */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Probable Root Cause
                  </span>
                  {hypotheses.length > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/60 font-mono">
                      Suspected (Unconfirmed)
                    </span>
                  )}
                </div>

                {hypotheses.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-bold text-white tracking-tight">
                          #{hypotheses[0].rank} — {hypotheses[0].title}
                        </h4>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {hypotheses[0].description}
                        </p>
                      </div>

                      {/* Confidence Meter */}
                      <div className="bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 text-right flex-shrink-0">
                        <span className="text-[10px] text-slate-400 block">Heuristic Confidence</span>
                        <span className="font-mono text-xs font-bold text-cyan-400">
                          {Math.round(hypotheses[0].confidence_score * 100)}%
                        </span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                          <div
                            className="h-full bg-cyan-500 rounded-full"
                            style={{ width: `${Math.round(hypotheses[0].confidence_score * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 font-mono">
                      Basis: {hypotheses[0].confidence_basis}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 border border-dashed border-slate-800 rounded-lg text-center">
                    <p className="text-xs text-slate-400">Analysis not executed yet.</p>
                    <button
                      type="button"
                      onClick={() => onInvestigate(incident)}
                      disabled={investigating}
                      className="mt-2 text-xs text-cyan-400 hover:text-cyan-300 underline font-medium"
                    >
                      Click here to run multi-agent investigation
                    </button>
                  </div>
                )}
              </div>

              {/* Heuristic Basis Note */}
              <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/40 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Probabilistic Verification Notice:</strong> Hypotheses and remediation steps are
                  derived from error signature heuristics and local code search. Hypotheses are marked as
                  unconfirmed pending live telemetry verification.
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: EVIDENCE */}
          {activeTab === 'evidence' && (
            <div className="space-y-3">
              {/* Evidence Search Filter */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={evidenceSearch}
                  onChange={(e) => setEvidenceSearch(e.target.value)}
                  placeholder="Filter log evidence lines by message, traceback, or status code..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Log List */}
              <div className="space-y-2">
                {filteredEvidenceLogs.length === 0 ? (
                  <div className="p-6 border border-dashed border-slate-800 rounded-lg text-center text-xs text-slate-500">
                    No log lines match the filter.
                  </div>
                ) : (
                  filteredEvidenceLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 font-mono text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500">Line #{log.line_number}</span>
                          <span>•</span>
                          <span>{log.timestamp}</span>
                          <span>•</span>
                          <span className="text-cyan-400">{log.service}</span>
                        </div>
                        <span
                          className={`font-bold px-1.5 py-0.2 rounded ${
                            log.severity === 'ERROR' || log.severity === 'CRITICAL'
                              ? 'text-rose-400 bg-rose-950/60'
                              : 'text-amber-400 bg-amber-950/60'
                          }`}
                        >
                          {log.severity}
                        </span>
                      </div>
                      <pre className="text-slate-300 whitespace-pre-wrap break-all leading-relaxed bg-slate-900/60 p-2 rounded border border-slate-800/60">
                        {log.raw_log}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ANALYSIS & FIXES */}
          {activeTab === 'fixes' && (
            <div className="space-y-4">
              {/* Detection Reason */}
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Detection Signature & Reason
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">{incident.detection_reason}</p>
                <div className="text-[10px] font-mono text-slate-500 pt-1">
                  Method: {incident.detection_method} • Model: {incident.ml_model_used || 'Rule-based threshold'}
                </div>
              </div>

              {/* Hypotheses List */}
              {hypotheses.length > 0 && (
                <div className="space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Evaluated Hypotheses ({hypotheses.length})
                  </span>
                  {hypotheses.map((hyp) => (
                    <div
                      key={hyp.id}
                      className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white">
                          #{hyp.rank} — {hyp.title}
                        </h4>
                        <span className="text-[11px] font-mono text-cyan-400 font-semibold">
                          Confidence: {Math.round(hyp.confidence_score * 100)}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{hyp.description}</p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {hyp.supporting_evidence && hyp.supporting_evidence.length > 0 && (
                          <div className="p-2.5 rounded bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 space-y-1">
                            <span className="font-semibold text-emerald-400 block uppercase tracking-wider text-[10px]">
                              Supporting Evidence:
                            </span>
                            <ul className="space-y-0.5">
                              {hyp.supporting_evidence.map((ev, i) => (
                                <li key={i} className="flex items-start gap-1">
                                  <span className="text-emerald-400">•</span>
                                  <span>{ev}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {hyp.missing_information && hyp.missing_information.length > 0 && (
                          <div className="p-2.5 rounded bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 space-y-1">
                            <span className="font-semibold text-amber-400 block uppercase tracking-wider text-[10px]">
                              Missing Information Needed:
                            </span>
                            <ul className="space-y-0.5">
                              {hyp.missing_information.map((mi, i) => (
                                <li key={i} className="flex items-start gap-1">
                                  <span className="text-amber-400">•</span>
                                  <span>{mi}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Code Context from Connected Repository */}
              {codeContext && codeContext.items && codeContext.items.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Code Context Citations (No Hallucination)
                  </span>
                  {codeContext.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden text-xs"
                    >
                      <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <FileCode className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="text-slate-200">{item.file_path}</span>
                          <span className="text-slate-500">
                            (Lines {item.line_start}-{item.line_end})
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">{item.relevance_reason}</span>
                      </div>
                      <pre className="p-3 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
                        {item.code_snippet}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {/* Recommended Fixes */}
              <div className="space-y-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Recommended Remediation Steps ({proposedFixes.length})
                </span>

                {proposedFixes.length === 0 ? (
                  <div className="p-6 border border-dashed border-slate-800 rounded-lg text-center text-xs text-slate-400">
                    No remediation procedures generated yet. Click &quot;Run Multi-Agent Analysis&quot;.
                  </div>
                ) : (
                  proposedFixes.map((fix) => (
                    <div
                      key={fix.id}
                      className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800">
                            {fix.category}
                          </span>
                          <h4 className="text-xs font-bold text-white">{fix.title}</h4>
                        </div>
                        <span className="text-[10px] text-amber-300 font-mono">
                          Requires Operator Verification
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{fix.description}</p>

                      {/* Action items */}
                      {fix.action_items && fix.action_items.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">
                            Action Items:
                          </span>
                          <ol className="list-decimal list-inside space-y-0.5 text-xs text-slate-300">
                            {fix.action_items.map((action, i) => (
                              <li key={i}>{action}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Code Diff if available */}
                      {fix.code_diff && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">
                              Proposed Code Patch Diff:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(fix.code_diff!, fix.id)}
                              className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                            >
                              {copiedKey === fix.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === fix.id ? 'Copied' : 'Copy Patch'}</span>
                            </button>
                          </div>
                          <pre className="p-3 rounded-lg bg-slate-950 text-xs font-mono text-emerald-300 border border-slate-800 overflow-x-auto leading-relaxed">
                            {fix.code_diff}
                          </pre>
                        </div>
                      )}

                      {/* Config Snippet if available */}
                      {fix.config_snippet && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">
                              Configuration Snippet:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(fix.config_snippet!, `${fix.id}_cfg`)}
                              className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                            >
                              {copiedKey === `${fix.id}_cfg` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === `${fix.id}_cfg` ? 'Copied' : 'Copy Config'}</span>
                            </button>
                          </div>
                          <pre className="p-3 rounded-lg bg-slate-950 text-xs font-mono text-amber-300 border border-slate-800 overflow-x-auto leading-relaxed">
                            {fix.config_snippet}
                          </pre>
                        </div>
                      )}

                      {/* Verification Steps */}
                      {fix.verification_steps && fix.verification_steps.length > 0 && (
                        <div className="p-2.5 rounded bg-slate-900 border border-slate-800 space-y-1">
                          <span className="text-[10px] font-semibold uppercase text-cyan-400 tracking-wider">
                            Verification Checklist:
                          </span>
                          <ul className="space-y-1 text-xs text-slate-300">
                            {fix.verification_steps.map((step, i) => (
                              <li key={i} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  className="rounded bg-slate-800 border-slate-700 text-cyan-500 pointer-events-none"
                                  readOnly
                                />
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="space-y-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Chronological Event & Agent Execution Timeline
              </span>

              <div className="relative border-l border-slate-800 ml-3 pl-5 space-y-5">
                {(timeline.length > 0
                  ? timeline
                  : [
                      {
                        timestamp: incident.first_seen,
                        event: 'First anomalous error signature recorded',
                        service: incident.service,
                        severity: incident.severity,
                      },
                      ...incident.evidence_logs.map((l) => ({
                        timestamp: l.timestamp,
                        event: l.message,
                        service: l.service,
                        severity: l.severity,
                      })),
                      {
                        timestamp: incident.last_seen,
                        event: 'Most recent anomalous failure recorded',
                        service: incident.service,
                        severity: incident.severity,
                      },
                    ]
                ).map((evt, idx) => (
                  <div key={idx} className="relative">
                    <div className="absolute -left-[27px] top-1 w-2.5 h-2.5 rounded-full bg-slate-800 border-2 border-cyan-500" />
                    <div className="text-[10px] font-mono text-slate-500">{evt.timestamp}</div>
                    <div className="text-xs font-medium text-slate-200 mt-0.5">{evt.event}</div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      service: {evt.service} • severity: {evt.severity}
                    </div>
                  </div>
                ))}
              </div>

              {/* Agent execution trace timings */}
              {traces.length > 0 && (
                <div className="mt-6 pt-4 border-t border-slate-800 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Agent Execution Telemetry
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {traces.map((tr, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-slate-200 text-[11px]">{tr.agent_name}</div>
                          <div className="text-[10px] text-slate-500">{tr.message}</div>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-[11px] text-cyan-400">
                            {Math.round(tr.execution_time_ms)}ms
                          </span>
                          <div className="text-[10px] text-emerald-400 font-mono">{tr.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
