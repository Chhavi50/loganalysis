import React, { useState } from 'react';
import type {
  Incident,
  IncidentReport,
  WorkflowExecutionResponse,
  AgentTrace,
  ProposedFix,
  Hypothesis
} from '../types';
import {
  Cpu,
  Download,
  CheckCircle,
  FileCode,
  Wrench,
  Clock,
  ListTree,
  Terminal,
  Copy,
  Check,
  HelpCircle,
  ShieldAlert
} from 'lucide-react';
import { getReportDownloadUrl } from '../services/api';

interface IncidentWorkspaceProps {
  incident: Incident;
  report: IncidentReport | null;
  workflowResult: WorkflowExecutionResponse | null;
  onInvestigate: (incident: Incident) => void;
  investigating: boolean;
}

export const IncidentWorkspace: React.FC<IncidentWorkspaceProps> = ({
  incident,
  report,
  workflowResult,
  onInvestigate,
  investigating
}) => {
  const [activeTab, setActiveTab] = useState<'rca' | 'code' | 'fixes' | 'timeline' | 'evidence'>('rca');
  const [copiedDiffId, setCopiedDiffId] = useState<string | null>(null);

  // Consolidated data from report or workflowResult
  const hypotheses: Hypothesis[] = report?.hypotheses || workflowResult?.hypotheses || [];
  const codeContext = report?.code_context || workflowResult?.code_context;
  const proposedFixes: ProposedFix[] = report?.proposed_fixes || workflowResult?.proposed_fixes || [];
  const traces: AgentTrace[] = report?.agent_traces || workflowResult?.agent_traces || [];
  const timeline = report?.timeline_events || [];

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedDiffId(id);
    setTimeout(() => setCopiedDiffId(null), 2000);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg mb-8">
      {/* Incident Header */}
      <div className="p-6 bg-slate-900/90 border-b border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-rose-950 text-rose-400 border border-rose-800">
                {incident.severity}
              </span>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                svc: {incident.service}
              </span>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
                id: {incident.id}
              </span>
              <span className="text-xs font-mono text-slate-500">
                status: {incident.status}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">{incident.title}</h2>
            <p className="text-xs text-slate-400 max-w-3xl">{incident.detection_reason}</p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <button
              onClick={() => onInvestigate(incident)}
              disabled={investigating}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md shadow-cyan-900/20 transition disabled:opacity-50"
            >
              {investigating ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Running Orchestrator...</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4" />
                  <span>{report ? 'Re-Run Multi-Agent Workflow' : 'Run Multi-Agent Workflow'}</span>
                </>
              )}
            </button>

            {report && (
              <>
                <a
                  href={getReportDownloadUrl(incident.id, 'markdown')}
                  download={`incident_report_${incident.id}.md`}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
                  title="Download Markdown Report"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Export .MD</span>
                </a>

                <a
                  href={getReportDownloadUrl(incident.id, 'json')}
                  download={`incident_report_${incident.id}.json`}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
                  title="Download JSON Report"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Export JSON</span>
                </a>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Agent Orchestrator Pipeline Stepper */}
      <div className="px-6 py-4 bg-slate-950/60 border-b border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <ListTree className="w-3.5 h-3.5 text-cyan-400" />
            <span>Central Orchestrator Agent Pipeline</span>
          </span>
          <span className="text-[11px] font-mono text-slate-500">Sequential Execution Workflow</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {[
            { name: 'Log Ingestion', agent: 'Log Ingestion Agent', defaultDone: true },
            { name: 'Anomaly Detection', agent: 'Anomaly Detection Agent', defaultDone: true },
            { name: 'Code Context', agent: 'Code Context Agent' },
            { name: 'Root Cause (RCA)', agent: 'Root Cause Analysis Agent' },
            { name: 'Solution Gen', agent: 'Solution Generation Agent' },
            { name: 'Reporting', agent: 'Reporting Agent' },
          ].map((step, idx) => {
            const trace = traces.find(t => t.agent_name.toLowerCase().includes(step.name.toLowerCase()));
            const isCompleted = step.defaultDone || Boolean(trace && trace.status === 'SUCCESS');
            const isRunning = investigating && !isCompleted;

            return (
              <div
                key={idx}
                className={`p-2.5 rounded-lg border text-left transition ${
                  isCompleted
                    ? 'bg-slate-900 border-emerald-800/60 text-slate-200'
                    : isRunning
                    ? 'bg-cyan-950/30 border-cyan-800/80 text-cyan-300 animate-pulse'
                    : 'bg-slate-950/40 border-slate-800 text-slate-500'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-mono text-slate-400">0{idx + 1}</span>
                  {isCompleted ? (
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-700" />
                  )}
                </div>
                <div className="text-xs font-medium truncate">{step.name}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                  {trace ? `${trace.execution_time_ms}ms` : isCompleted ? 'Ready' : 'Pending'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-6 border-b border-slate-800 bg-slate-900/60 overflow-x-auto">
        {[
          { id: 'rca', label: 'Root Cause Analysis', icon: HelpCircle },
          { id: 'code', label: `Code Context (${codeContext?.items?.length || 0})`, icon: FileCode },
          { id: 'fixes', label: `Remediations (${proposedFixes.length})`, icon: Wrench },
          { id: 'timeline', label: 'Timeline', icon: Clock },
          { id: 'evidence', label: `Log Evidence (${incident.evidence_logs.length})`, icon: Terminal },
        ].map((tab) => {
          const IconComp = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 py-3 px-3.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                isActive
                  ? 'border-cyan-400 text-cyan-300 font-semibold bg-slate-800/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <IconComp className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Contents */}
      <div className="p-6">
        {/* TAB 1: Root Cause Analysis */}
        {activeTab === 'rca' && (
          <div className="space-y-6">
            {/* Uncertainty banner */}
            <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-800/50 flex items-start gap-3">
              <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
              <div className="text-xs text-amber-200/90 leading-relaxed">
                <span className="font-semibold text-amber-300">Heuristic Probabilistic Analysis:</span> Hypotheses
                and confidence scores are calculated through signature heuristics and GenAI inference. They indicate
                suspected causes requiring verification with live metrics, not guaranteed ground truth.
              </div>
            </div>

            {hypotheses.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center">
                <Cpu className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-300 font-medium">Investigation not executed yet</p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Click &quot;Run Multi-Agent Workflow&quot; above to trigger Root Cause Analysis and Solution Generation.
                </p>
                <button
                  onClick={() => onInvestigate(incident)}
                  disabled={investigating}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium"
                >
                  Start Investigation
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {hypotheses.map((hyp) => {
                  const confidencePct = Math.round(hyp.confidence_score * 100);
                  return (
                    <div
                      key={hyp.id}
                      className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800 flex items-center justify-center font-mono text-xs font-bold">
                            #{hyp.rank}
                          </span>
                          <h4 className="text-sm font-bold text-white tracking-tight">{hyp.title}</h4>
                        </div>

                        {/* Confidence Meter */}
                        <div className="flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800">
                          <span className="text-[11px] text-slate-400">Heuristic Confidence:</span>
                          <span className="font-mono text-xs font-bold text-cyan-400">{confidencePct}%</span>
                          <div className="w-16 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 rounded-full"
                              style={{ width: `${confidencePct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{hyp.description}</p>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Basis: {hyp.confidence_basis} • Status:{' '}
                        <span className="text-amber-400">Suspected (Unconfirmed)</span>
                      </div>

                      {/* Supporting Evidence & Missing Info */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        {hyp.supporting_evidence && hyp.supporting_evidence.length > 0 && (
                          <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5">
                            <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                              Supporting Evidence
                            </span>
                            <ul className="space-y-1 text-xs text-slate-300">
                              {hyp.supporting_evidence.map((ev, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="text-emerald-500 mt-0.5">•</span>
                                  <span>{ev}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {hyp.missing_information && hyp.missing_information.length > 0 && (
                          <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5">
                            <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
                              Missing Information Needed
                            </span>
                            <ul className="space-y-1 text-xs text-slate-300">
                              {hyp.missing_information.map((mi, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="text-amber-500 mt-0.5">•</span>
                                  <span>{mi}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Code Context */}
        {activeTab === 'code' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
              <span>Source Repository: <code className="text-cyan-400">{codeContext?.source_repository || 'sample_codebase (Local)'}</code></span>
              <span>Status: <span className={codeContext?.available ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>{codeContext?.available ? 'CONNECTED' : 'UNAVAILABLE'}</span></span>
            </div>

            {!codeContext || !codeContext.available || codeContext.items.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center">
                <FileCode className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-300 font-medium">No Code Context Found</p>
                <p className="text-xs text-slate-500 mt-1">{codeContext?.notes || 'Run the investigation agent to search the sample codebase.'}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {codeContext.items.map((item, idx) => (
                  <div key={idx} className="rounded-xl bg-slate-950/80 border border-slate-800 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileCode className="w-4 h-4 text-cyan-400" />
                        <span className="font-mono text-xs font-semibold text-white">{item.file_path}</span>
                        <span className="text-[11px] text-slate-500 font-mono">Lines {item.line_start}-{item.line_end}</span>
                      </div>
                      <span className="text-xs text-slate-400">{item.relevance_reason}</span>
                    </div>
                    <pre className="p-4 text-xs font-mono text-slate-300 bg-slate-950 overflow-x-auto leading-relaxed">
                      <code>{item.code_snippet}</code>
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Proposed Fixes */}
        {activeTab === 'fixes' && (
          <div className="space-y-6">
            <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-800/50 text-xs text-cyan-200/90 leading-relaxed">
              <span className="font-semibold text-cyan-300">Safe Operator Remediation:</span> Recommendations are
              formulated as proposed fixes requiring human approval and verification. Automated changes are never applied directly to production.
            </div>

            {proposedFixes.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center">
                <Wrench className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-300 font-medium">No remediations generated yet</p>
                <p className="text-xs text-slate-500 mt-1">Run the investigation workflow to generate categorized fixes.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {proposedFixes.map((fix) => (
                  <div key={fix.id} className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800">
                          {fix.category}
                        </span>
                        <h4 className="text-sm font-bold text-white">{fix.title}</h4>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 font-mono">
                        {fix.status_label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300">{fix.description}</p>
                    <div className="text-xs text-slate-400 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
                      <span className="text-slate-300 font-semibold">Rationale: </span>
                      {fix.rationale}
                    </div>

                    {/* Action items */}
                    {fix.action_items && fix.action_items.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          Action Items
                        </span>
                        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300 font-medium">
                          {fix.action_items.map((action, i) => (
                            <li key={i}>{action}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {/* Code Diff if available */}
                    {fix.code_diff && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                            Suggested Code Patch
                          </span>
                          <button
                            onClick={() => handleCopy(fix.code_diff!, fix.id)}
                            className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                          >
                            {copiedDiffId === fix.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedDiffId === fix.id ? 'Copied' : 'Copy Diff'}</span>
                          </button>
                        </div>
                        <pre className="p-3 rounded-lg bg-slate-950 text-xs font-mono text-emerald-300 border border-slate-800 overflow-x-auto leading-relaxed">
                          <code>{fix.code_diff}</code>
                        </pre>
                      </div>
                    )}

                    {/* Config Snippet if available */}
                    {fix.config_snippet && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                            Configuration Update
                          </span>
                          <button
                            onClick={() => handleCopy(fix.config_snippet!, fix.id + '_cfg')}
                            className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                          >
                            {copiedDiffId === fix.id + '_cfg' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedDiffId === fix.id + '_cfg' ? 'Copied' : 'Copy Config'}</span>
                          </button>
                        </div>
                        <pre className="p-3 rounded-lg bg-slate-950 text-xs font-mono text-amber-300 border border-slate-800 overflow-x-auto leading-relaxed">
                          <code>{fix.config_snippet}</code>
                        </pre>
                      </div>
                    )}

                    {/* Verification Steps */}
                    {fix.verification_steps && fix.verification_steps.length > 0 && (
                      <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800/80 space-y-1.5">
                        <span className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">
                          Verification Checklist
                        </span>
                        <ul className="space-y-1 text-xs text-slate-300">
                          {fix.verification_steps.map((step, i) => (
                            <li key={i} className="flex items-center gap-2">
                              <input type="checkbox" className="rounded bg-slate-800 border-slate-700 text-cyan-500" readOnly />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Timeline */}
        {activeTab === 'timeline' && (
          <div className="space-y-4">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Chronological Event Timeline</h4>
            <div className="relative border-l border-slate-800 ml-3 pl-6 space-y-6">
              {(timeline.length > 0 ? timeline : [
                { timestamp: incident.first_seen, event: 'Incident signature first observed', service: incident.service, severity: incident.severity },
                ...incident.evidence_logs.map(l => ({ timestamp: l.timestamp, event: l.message, service: l.service, severity: l.severity })),
                { timestamp: incident.last_seen, event: 'Most recent anomalous failure', service: incident.service, severity: incident.severity }
              ]).map((evt, idx) => (
                <div key={idx} className="relative group">
                  <div className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-slate-800 border-2 border-cyan-500" />
                  <div className="text-[11px] font-mono text-slate-500 mb-0.5">{evt.timestamp}</div>
                  <div className="text-xs font-medium text-slate-200">{evt.event}</div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">service: {evt.service} • severity: {evt.severity}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: Log Evidence */}
        {activeTab === 'evidence' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>Isolated Logs ({incident.evidence_logs.length})</span>
              <span>Unaltered Raw Evidence</span>
            </div>
            {incident.evidence_logs.map((log) => (
              <div key={log.id} className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 font-mono text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                  <span>Line #{log.line_number} • {log.timestamp}</span>
                  <span className="text-rose-400 font-bold">{log.severity}</span>
                </div>
                <pre className="text-slate-300 whitespace-pre-wrap break-all leading-relaxed">
                  {log.raw_log}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
