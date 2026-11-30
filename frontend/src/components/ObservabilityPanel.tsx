import React, { useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Clock, AlertTriangle, RotateCcw, Cpu } from 'lucide-react';
import type { ObservabilitySnapshot } from '../types';

interface ObservabilityPanelProps {
  telemetry: ObservabilitySnapshot | null;
}

export const ObservabilityPanel: React.FC<ObservabilityPanelProps> = ({ telemetry }) => {
  const [expanded, setExpanded] = useState(false);

  if (!telemetry) return null;

  const { api_metrics, agent_metrics, counters, recent_traces } = telemetry;

  return (
    <section aria-label="System Observability" className="pt-2">
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/50">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/40 transition"
          aria-expanded={expanded}
        >
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>Platform Observability &amp; Telemetry</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
              Avg API: {api_metrics.avg_latency_ms}ms
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              P95: {api_metrics.p95_latency_ms}ms
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
              Retries: {counters.total_retries}
            </span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                counters.total_agent_failures > 0
                  ? 'bg-rose-950/60 text-rose-300 border-rose-800/70'
                  : 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
              }`}
            >
              Failures: {counters.total_agent_failures}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>{expanded ? 'Hide Telemetry' : 'Show Telemetry'}</span>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {expanded && (
          <div className="p-5 border-t border-slate-800 bg-slate-900/80 space-y-5">
            {/* Top Telemetry Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>API Requests / Errors</span>
                </div>
                <div className="text-sm font-mono font-bold text-white">
                  {api_metrics.total_requests}{' '}
                  <span className="text-xs font-normal text-rose-400">
                    ({api_metrics.error_requests} err)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                  <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                  <span>LLM / Fallback Calls</span>
                </div>
                <div className="text-sm font-mono font-bold text-white">
                  {counters.llm_calls}{' '}
                  <span className="text-xs font-normal text-amber-400">
                    ({counters.llm_fallbacks} fallback)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  <span>Retry Attempts</span>
                </div>
                <div className="text-sm font-mono font-bold text-amber-300">
                  {counters.total_retries}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span>Agent Failures</span>
                </div>
                <div className="text-sm font-mono font-bold text-rose-300">
                  {counters.total_agent_failures}
                </div>
              </div>
            </div>

            {/* Agent Execution Metrics & Recent OpenTelemetry Spans */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Agent Execution Table */}
              <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950/50">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">Agent Execution Tracking</h3>
                  <span className="text-[10px] font-mono text-slate-500">Prometheus + OTel</span>
                </div>
                {agent_metrics.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">No agent executions recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] font-mono">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2 px-3">Agent</th>
                          <th className="py-2 px-2">Runs</th>
                          <th className="py-2 px-2">Fail</th>
                          <th className="py-2 px-2">Avg</th>
                          <th className="py-2 px-3">Last</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {agent_metrics.map((ag) => (
                          <tr key={ag.agent_name} className="hover:bg-slate-800/30">
                            <td className="py-2 px-3 text-slate-200">{ag.agent_name}</td>
                            <td className="py-2 px-2 text-cyan-300">{ag.executions}</td>
                            <td className="py-2 px-2 text-rose-400">{ag.failures}</td>
                            <td className="py-2 px-2 text-slate-300">{ag.avg_ms}ms</td>
                            <td className="py-2 px-3 text-slate-400">{ag.last_ms}ms</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Recent OTel Spans */}
              <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950/50">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">Recent OpenTelemetry Traces</h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    Metrics: {telemetry.prometheus_endpoint}
                  </span>
                </div>
                {recent_traces.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">No trace spans recorded yet.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/60">
                    {recent_traces.slice(0, 10).map((sp) => (
                      <div key={sp.span_id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="min-w-0">
                          <div className="text-slate-200 truncate">{sp.name}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            trace: {sp.trace_id.slice(0, 12)}...
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              sp.status === 'ERROR'
                                ? 'bg-rose-950 text-rose-300'
                                : 'bg-emerald-950 text-emerald-300'
                            }`}
                          >
                            {sp.status}
                          </span>
                          <span className="text-cyan-300">{sp.duration_ms}ms</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
