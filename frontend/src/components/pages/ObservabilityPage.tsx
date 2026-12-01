import React from 'react';
import { Activity, Clock, Cpu, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { HealthStatus, ObservabilitySnapshot } from '../../types';

interface ObservabilityPageProps {
  telemetry: ObservabilitySnapshot | null;
  health: HealthStatus | null;
}

export const ObservabilityPage: React.FC<ObservabilityPageProps> = ({ telemetry, health }) => {
  if (!telemetry) {
    return (
      <div className="bg-[#0d121d] border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400 font-mono">
        Loading OpenTelemetry &amp; Prometheus telemetry...
      </div>
    );
  }

  const { api_metrics, agent_metrics, counters, recent_traces } = telemetry;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Platform Observability</h1>
          <p className="text-xs text-slate-400">
            OpenTelemetry distributed traces, Prometheus HTTP/agent metrics, and LLM provider status.
          </p>
        </div>
        <span className="px-3 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] font-mono text-cyan-300">
          Prometheus: {telemetry.prometheus_endpoint}
        </span>
      </div>

      {/* Top Telemetry KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>API Avg / P95</span>
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {api_metrics.avg_latency_ms}ms{' '}
            <span className="text-xs font-normal text-slate-400">/ {api_metrics.p95_latency_ms}ms</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Activity className="w-3.5 h-3.5 text-sky-400" />
            <span>HTTP Requests</span>
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {api_metrics.total_requests}{' '}
            <span className="text-xs font-normal text-rose-400">({api_metrics.error_requests} err)</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-indigo-400" />
            <span>AI Provider</span>
          </div>
          <div className="text-sm font-bold font-mono text-cyan-300 pt-1">
            {health?.llm_provider && health.llm_provider !== 'none'
              ? health.llm_provider.toUpperCase()
              : 'Deterministic Fallback'}
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            {counters.llm_calls} calls • {counters.llm_fallbacks} fallbacks
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Retries</span>
          </div>
          <div className="text-xl font-bold font-mono text-amber-300">{counters.total_retries}</div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            <span>Agent Failures</span>
          </div>
          <div className="text-xl font-bold font-mono text-rose-300">
            {counters.total_agent_failures}
          </div>
        </div>
      </div>

      {/* Agent Execution Times & Endpoint Latency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-bold text-white">Agent Execution Metrics</h2>
            <span className="text-[10px] font-mono text-slate-500">6-Agent Pipeline</span>
          </div>
          {agent_metrics.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No agent executions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[10px] uppercase">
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

        <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-bold text-white">HTTP Endpoint Latency</h2>
            <span className="text-[10px] font-mono text-slate-500">Prometheus Histograms</span>
          </div>
          {api_metrics.endpoints.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No endpoint traffic recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[10px] uppercase">
                  <tr>
                    <th className="py-2 px-3">Endpoint</th>
                    <th className="py-2 px-2">Count</th>
                    <th className="py-2 px-2">Avg</th>
                    <th className="py-2 px-3">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {api_metrics.endpoints.map((ep) => (
                    <tr key={ep.endpoint} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 text-slate-200 truncate max-w-[200px]">{ep.endpoint}</td>
                      <td className="py-2 px-2 text-cyan-300">{ep.count}</td>
                      <td className="py-2 px-2 text-slate-300">{ep.avg_ms}ms</td>
                      <td className="py-2 px-3 text-slate-400">{ep.max_ms}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent OpenTelemetry Traces */}
      <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-xs font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Recent OpenTelemetry Distributed Traces</span>
          </h2>
          <span className="text-[10px] font-mono text-slate-500">{recent_traces.length} recent spans</span>
        </div>
        {recent_traces.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 text-center">No trace spans recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-800/60 max-h-80 overflow-y-auto">
            {recent_traces.map((sp) => (
              <div key={sp.span_id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-mono">
                <div className="min-w-0">
                  <div className="text-slate-200 truncate">{sp.name}</div>
                  <div className="text-[10px] text-slate-500 truncate">
                    trace_id: {sp.trace_id} • span_id: {sp.span_id}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${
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
  );
};
