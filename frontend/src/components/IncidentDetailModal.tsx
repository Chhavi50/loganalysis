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
  FileText,
  RotateCcw,
  UserCheck,
  MessageSquare,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  AssignableUser,
  Incident,
  IncidentComment,
  IncidentReport,
  WorkflowExecutionResponse,
  AgentTrace,
  ProposedFix,
  Hypothesis,
  SeverityLevel,
} from '../types';
import {
  getReportDownloadUrl,
  fetchIncidentComments,
  addIncidentComment,
  editIncidentComment,
  deleteIncidentComment,
} from '../services/api';

interface IncidentDetailModalProps {
  incident: Incident | null;
  report: IncidentReport | null;
  workflowResult: WorkflowExecutionResponse | null;
  isOpen: boolean;
  onClose: () => void;
  onInvestigate: (incident: Incident) => void;
  onRetryReport?: (incident: Incident) => void;
  investigating: boolean;
  assignableUsers?: AssignableUser[];
  currentUserId?: string;
  onAssign?: (incidentId: string, userId: string) => Promise<void>;
  onUnassign?: (incidentId: string) => Promise<void>;
}

export const IncidentDetailModal: React.FC<IncidentDetailModalProps> = ({
  incident,
  report,
  workflowResult,
  isOpen,
  onClose,
  onInvestigate,
  onRetryReport,
  investigating,
  assignableUsers = [],
  currentUserId,
  onAssign,
  onUnassign,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'evidence' | 'fixes' | 'timeline' | 'report' | 'comments'>('overview');
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [comments, setComments] = useState<IncidentComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');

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

  useEffect(() => {
    if (!isOpen || !incident || activeTab !== 'comments') return;
    let cancelled = false;
    setCommentsLoading(true);
    setCommentError(null);
    fetchIncidentComments(incident.id)
      .then((data) => {
        if (!cancelled) setComments(data);
      })
      .catch((err: any) => {
        if (!cancelled) setCommentError(err.message || 'Failed to load comments');
      })
      .finally(() => {
        if (!cancelled) setCommentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, incident, activeTab]);

  if (!isOpen || !incident) return null;

  const handleAssignChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const targetUserId = e.target.value;
    if (!targetUserId || !onAssign) return;
    setAssigning(true);
    try {
      await onAssign(incident.id, targetUserId);
    } finally {
      setAssigning(false);
    }
  };

  const handleUnassign = async () => {
    if (!onUnassign) return;
    setAssigning(true);
    try {
      await onUnassign(incident.id);
    } finally {
      setAssigning(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmittingComment(true);
    setCommentError(null);
    try {
      const created = await addIncidentComment(incident.id, newComment.trim());
      setComments((prev) => [...prev, created]);
      setNewComment('');
    } catch (err: any) {
      setCommentError(err.message || 'Failed to post comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editingContent.trim()) return;
    setCommentError(null);
    try {
      const updated = await editIncidentComment(incident.id, commentId, editingContent.trim());
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      setEditingCommentId(null);
      setEditingContent('');
    } catch (err: any) {
      setCommentError(err.message || 'Failed to update comment');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setCommentError(null);
    try {
      await deleteIncidentComment(incident.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: any) {
      setCommentError(err.message || 'Failed to delete comment');
    }
  };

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
              {report?.analysis_mode && ['llm', 'gemini', 'openai'].includes(report.analysis_mode)
                ? `External LLM (${report.analysis_mode.toUpperCase()})`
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

          {/* Assigned To Collaboration Bar */}
          <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <UserCheck className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-slate-400">Assigned To:</span>
              {incident.assignment ? (
                <span className="font-medium text-slate-200">
                  {incident.assignment.assigned_to_name}{' '}
                  <span className="text-slate-400 font-mono text-[11px]">
                    ({incident.assignment.assigned_to_email})
                  </span>
                </span>
              ) : (
                <span className="text-slate-500 font-mono">Unassigned</span>
              )}
            </div>
            {(onAssign || onUnassign) && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Assign incident to user"
                  value={incident.assignment?.assigned_to_user_id || ''}
                  onChange={handleAssignChange}
                  disabled={assigning}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                >
                  <option value="">
                    {incident.assignment ? 'Reassign to...' : 'Assign to engineer...'}
                  </option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.email})
                    </option>
                  ))}
                </select>
                {incident.assignment && onUnassign && (
                  <button
                    type="button"
                    onClick={handleUnassign}
                    disabled={assigning}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] border border-slate-700 transition disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Report Status Banner (Generated or Failed) */}
        {(report || workflowResult?.report_status === 'FAILED') && (
          <div
            className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0 ${
              workflowResult?.report_status === 'FAILED' && !report
                ? 'bg-rose-950/60 border-rose-800/80 text-rose-200'
                : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
            }`}
          >
            {workflowResult?.report_status === 'FAILED' && !report ? (
              <>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  <span>
                    <strong>Report Generation Failed:</strong>{' '}
                    {workflowResult.report_error || 'Unexpected error during report synthesis.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => (onRetryReport ? onRetryReport(incident) : onInvestigate(incident))}
                  disabled={investigating}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-semibold transition disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry Generation</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>
                    <strong>Report Generated</strong>{' '}
                    <span className="font-mono text-[11px] text-emerald-300/80">
                      ({report?.report_id})
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('report')}
                    className="px-2.5 py-1 rounded-md bg-emerald-800/60 hover:bg-emerald-700/70 text-emerald-100 text-[11px] font-medium border border-emerald-700/60 transition"
                  >
                    View Report
                  </button>
                  <a
                    href={getReportDownloadUrl(incident.id, 'markdown')}
                    download={`incident_report_${incident.id}.md`}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 transition"
                  >
                    Download Markdown
                  </a>
                  <a
                    href={getReportDownloadUrl(incident.id, 'json')}
                    download={`incident_report_${incident.id}.json`}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 transition"
                  >
                    Download JSON
                  </a>
                </div>
              </>
            )}
          </div>
        )}

        {/* Detail Tabs Bar */}
        <div className="flex items-center gap-1 px-5 border-b border-slate-800 bg-slate-900/80 flex-shrink-0 overflow-x-auto">
          {[
            { id: 'overview', label: '1. Overview', icon: HelpCircle },
            { id: 'evidence', label: `2. Evidence (${incident.evidence_logs?.length || 0})`, icon: Terminal },
            { id: 'fixes', label: `3. Analysis & Fixes (${proposedFixes.length})`, icon: Wrench },
            { id: 'timeline', label: '4. Timeline', icon: Clock },
            { id: 'report', label: '5. Report', icon: FileText },
            { id: 'comments', label: `6. Comments${comments.length ? ` (${comments.length})` : ''}`, icon: MessageSquare },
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
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-white">
                          #{hyp.rank} — {hyp.title}
                        </h4>
                        <span className="text-[11px] font-mono text-cyan-400 font-semibold flex-shrink-0">
                          Confidence: {Math.round(hyp.confidence_score * 100)}%
                        </span>
                      </div>
                      {/* RCA Confidence Visualization Bar */}
                      <div className="w-full h-1.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            hyp.confidence_score >= 0.8
                              ? 'bg-emerald-500'
                              : hyp.confidence_score >= 0.6
                              ? 'bg-cyan-500'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.round(hyp.confidence_score * 100)}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{hyp.description}</p>
                      <div className="text-[10px] font-mono text-slate-400 bg-slate-900/60 px-2.5 py-1.5 rounded border border-slate-800/80">
                        Confidence Basis: {hyp.confidence_basis}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {(hyp.verified_evidence?.length ? hyp.verified_evidence : hyp.supporting_evidence)?.length > 0 && (
                          <div className="p-2.5 rounded bg-slate-900/80 border border-emerald-900/60 text-[11px] text-slate-300 space-y-1">
                            <span className="font-semibold text-emerald-400 block uppercase tracking-wider text-[10px]">
                              Verified Log / Code Evidence:
                            </span>
                            <ul className="space-y-0.5">
                              {(hyp.verified_evidence?.length ? hyp.verified_evidence : hyp.supporting_evidence).map((ev, i) => (
                                <li key={i} className="flex items-start gap-1">
                                  <span className="text-emerald-400">•</span>
                                  <span className="break-all">{ev}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {hyp.assumptions && hyp.assumptions.length > 0 && (
                          <div className="p-2.5 rounded bg-slate-900/80 border border-indigo-900/60 text-[11px] text-slate-300 space-y-1">
                            <span className="font-semibold text-indigo-300 block uppercase tracking-wider text-[10px]">
                              AI / Heuristic Assumptions (Unverified):
                            </span>
                            <ul className="space-y-0.5">
                              {hyp.assumptions.map((asm, i) => (
                                <li key={i} className="flex items-start gap-1">
                                  <span className="text-indigo-400">•</span>
                                  <span>{asm}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {hyp.missing_information && hyp.missing_information.length > 0 && (
                          <div className="p-2.5 rounded bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 space-y-1 md:col-span-2">
                            <span className="font-semibold text-amber-400 block uppercase tracking-wider text-[10px]">
                              Missing Information Needed for Confirmation:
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

              {/* Agent-by-Agent Execution Timeline */}
              {traces.length > 0 && (
                <div className="mt-6 pt-4 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                      Agent-by-Agent Execution Timeline
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      Total: {Math.round(traces.reduce((s, t) => s + t.execution_time_ms, 0))}ms
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {(() => {
                      const maxMs = Math.max(1, ...traces.map((t) => t.execution_time_ms));
                      return traces.map((tr, i) => {
                        const pct = Math.max(6, Math.round((tr.execution_time_ms / maxMs) * 100));
                        return (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-semibold text-slate-200 text-[11px]">
                                  0{i + 1}. {tr.agent_name}
                                </div>
                                <div className="text-[10px] text-slate-500">{tr.message}</div>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <span className="font-mono text-[11px] text-cyan-400">
                                  {tr.execution_time_ms.toFixed(1)}ms
                                </span>
                                <div
                                  className={`text-[10px] font-mono ${
                                    tr.status === 'FAILED' ? 'text-rose-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {tr.status}
                                </div>
                              </div>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                              <div
                                className={`h-full ${tr.status === 'FAILED' ? 'bg-rose-500' : 'bg-cyan-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: FULL REPORT */}
          {activeTab === 'report' && (
            <div className="space-y-4">
              {!report ? (
                <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center space-y-3">
                  <FileText className="w-8 h-8 text-slate-600 mx-auto" />
                  <div className="text-xs text-slate-300 font-medium">
                    {workflowResult?.report_status === 'FAILED'
                      ? `Report generation failed: ${workflowResult.report_error || 'Unknown error'}`
                      : 'No report has been generated for this incident yet.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => (onRetryReport ? onRetryReport(incident) : onInvestigate(incident))}
                    disabled={investigating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{workflowResult?.report_status === 'FAILED' ? 'Retry Report Generation' : 'Generate Report'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                          Incident Report • {report.report_id}
                        </span>
                        <h3 className="text-sm font-bold text-white">{report.title}</h3>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Generated: {report.generated_at}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{report.executive_summary}</p>
                  </div>

                  {/* Verification Checklist */}
                  {report.proposed_fixes.some((f) => f.verification_steps?.length > 0) && (
                    <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 block">
                        Verification Checklist
                      </span>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {report.proposed_fixes.flatMap((f) => f.verification_steps || []).map((step, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-emerald-400 font-mono">[ ]</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Uncertainty & Next Steps */}
                  <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-900/50 text-xs text-amber-200/90 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 block">
                      Reliability &amp; Uncertainty Notes
                    </span>
                    <p className="leading-relaxed">{report.uncertainty_notes}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: COMMENTS */}
          {activeTab === 'comments' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Incident Investigation Comments
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  Chronological order
                </span>
              </div>

              {commentError && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-200">
                  {commentError}
                </div>
              )}

              {commentsLoading ? (
                <div className="p-6 text-center text-xs text-slate-400 font-mono">
                  Loading comments...
                </div>
              ) : comments.length === 0 ? (
                <div className="p-6 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
                  No comments yet. Add notes, findings, or handoff updates below.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {comments.map((cmt) => {
                    const isAuthor = currentUserId && cmt.user_id === currentUserId;
                    const isEditing = editingCommentId === cmt.id;
                    return (
                      <div
                        key={cmt.id}
                        className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-white">{cmt.author_name}</span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {new Date(cmt.created_at).toLocaleString()}
                            </span>
                          </div>
                          {isAuthor && !isEditing && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(cmt.id);
                                  setEditingContent(cmt.content);
                                }}
                                aria-label="Edit comment"
                                className="p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(cmt.id)}
                                aria-label="Delete comment"
                                className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              value={editingContent}
                              onChange={(e) => setEditingContent(e.target.value)}
                              rows={2}
                              className="w-full p-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(cmt.id)}
                                className="px-3 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-medium"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {cmt.content}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Comment Form */}
              <form onSubmit={handleAddComment} className="space-y-2 pt-2 border-t border-slate-800">
                <label htmlFor="new-incident-comment" className="block text-xs font-medium text-slate-300">
                  Add a comment
                </label>
                <textarea
                  id="new-incident-comment"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  rows={3}
                  placeholder="Document investigation findings, mitigation status, or handoff notes..."
                  className="w-full p-3 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingComment || !newComment.trim()}
                    className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    {submittingComment ? 'Posting...' : 'Post Comment'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
