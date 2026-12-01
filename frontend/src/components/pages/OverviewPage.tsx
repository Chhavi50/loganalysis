import React from 'react';
import {
  HeartPulse,
  Layers,
  Flame,
  AlertOctagon,
  ShieldAlert,
  ArrowRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import type {
  AnalyticsSnapshot,
  DashboardSummary,
  Incident,
  LogBatchItem,
  ServiceHealthScoreItem,
} from '../../types';
import { AnalyticsPanel } from '../AnalyticsPanel';
import { ServiceHealthPanel } from '../ServiceHealthPanel';
import type { NavTab } from '../layout/AppShell';

interface OverviewPageProps {
  summary: DashboardSummary | null;
  analytics: AnalyticsSnapshot | null;
  servicesHealth: ServiceHealthScoreItem[];
  incidents: Incident[];
  batches: LogBatchItem[];
  securityAlertCount: number;
  loading: boolean;
  onSelectIncident: (inc: Incident) => void;
  onNavigate: (tab: NavTab) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  summary,
  analytics,
  servicesHealth,
  incidents,
  batches,
  securityAlertCount,
  loading,
  onSelectIncident,
  onNavigate,
}) => {
  const avgHealthScore =
    servicesHealth.length > 0
      ? Math.round(
          servicesHealth.reduce((acc, s) => acc + s.health_score, 0) / servicesHealth.length
        )
      : 100;

  const kpis = [
    {
      label: 'System Health Score',
      value: `${avgHealthScore}/100`,
      sub: servicesHealth.length ? `${servicesHealth.length} service(s)` : 'No active incidents',
      icon: HeartPulse,
      color:
        avgHealthScore >= 85
          ? 'text-emerald-400'
          : avgHealthScore >= 60
          ? 'text-amber-400'
          : 'text-rose-400',
    },
    {
      label: 'Total Log Batches',
      value: batches.length.toLocaleString(),
      sub: `${(summary?.total_logs ?? 0).toLocaleString()} parsed entries`,
      icon: Layers,
      color: 'text-cyan-400',
    },
    {
      label: 'Total Incidents',
      value: (summary?.total_incidents ?? 0).toLocaleString(),
      sub: `${summary?.total_errors ?? 0} error logs`,
      icon: Flame,
      color: 'text-sky-400',
    },
    {
      label: 'Critical Incidents',
      value: (summary?.critical_incidents ?? 0).toLocaleString(),
      sub: `${summary?.high_incidents ?? 0} high severity`,
      icon: AlertOctagon,
      color: 'text-rose-400',
    },
    {
      label: 'Security Alerts',
      value: securityAlertCount.toLocaleString(),
      sub: 'SOC threat monitor',
      icon: ShieldAlert,
      color: 'text-violet-400',
    },
  ];

  const recentIncidents = incidents.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Operations &amp; Security Overview</h1>
          <p className="text-xs text-slate-400">
            Real-time metrics aggregated from your ingested logs, multi-agent investigations, and service health scores.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('logs')}
          className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
        >
          <span>Upload Logs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 5 Compact Real-Data KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="p-4 rounded-xl bg-[#0d121d] border border-slate-800/90 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400">{k.label}</span>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
              <div className={`text-2xl font-bold font-mono ${k.color}`}>{k.value}</div>
              <div className="text-[10px] font-mono text-slate-500">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Analytics Charts */}
      <AnalyticsPanel analytics={analytics} />

      {/* Service Health 0-100 Cards */}
      <ServiceHealthPanel services={servicesHealth} loading={loading} />

      {/* Recent Activity & Investigations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-cyan-400" />
              <span>Recent Incidents &amp; Investigations</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              View all →
            </button>
          </div>

          {recentIncidents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No incidents recorded yet. Upload logs in Log Explorer to begin.
            </p>
          ) : (
            <div className="space-y-2">
              {recentIncidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => onSelectIncident(inc)}
                  className="w-full text-left p-3 rounded-lg bg-slate-950/60 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{inc.title}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {inc.service} • {inc.severity} • {inc.status}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <span>Recent Upload Activity</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Log Explorer →
            </button>
          </div>

          {batches.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No log batches uploaded yet.</p>
          ) : (
            <div className="space-y-2">
              {batches.slice(0, 5).map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-slate-200 truncate">{b.filename}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {b.created_at.replace('T', ' ').slice(0, 19)}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-cyan-300 flex-shrink-0">
                    {b.total_lines} lines
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
