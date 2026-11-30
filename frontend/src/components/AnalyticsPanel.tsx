import React from 'react';
import { BarChart3, HeartPulse, TrendingUp } from 'lucide-react';
import type { AnalyticsSnapshot } from '../types';

interface AnalyticsPanelProps {
  analytics: AnalyticsSnapshot | null;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ analytics }) => {
  if (!analytics) return null;

  const { service_health, error_frequency, severity_distribution, status_distribution } = analytics;
  const hasData =
    service_health.length > 0 ||
    error_frequency.length > 0 ||
    Object.values(severity_distribution).some((v) => v > 0);

  if (!hasData) return null;

  const maxBucketTotal = Math.max(
    1,
    ...error_frequency.map((p) => p.errors + p.warnings + p.info)
  );
  const totalSeverity = Math.max(
    1,
    Object.values(severity_distribution).reduce((sum, v) => sum + v, 0)
  );

  const severityRows: Array<{
    key: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    barClass: string;
    textClass: string;
  }> = [
    { key: 'CRITICAL', barClass: 'bg-rose-500', textClass: 'text-rose-300' },
    { key: 'HIGH', barClass: 'bg-orange-500', textClass: 'text-orange-300' },
    { key: 'MEDIUM', barClass: 'bg-amber-500', textClass: 'text-amber-300' },
    { key: 'LOW', barClass: 'bg-slate-500', textClass: 'text-slate-300' },
  ];

  const getHealthBadge = (status: string) => {
    switch (status) {
      case 'CRITICAL':
        return 'bg-rose-950/80 text-rose-300 border-rose-800';
      case 'DEGRADED':
        return 'bg-amber-950/80 text-amber-300 border-amber-800';
      default:
        return 'bg-emerald-950/70 text-emerald-300 border-emerald-800';
    }
  };

  return (
    <section aria-label="Historical Analytics and Service Health" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* 1. Error Frequency Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <span>Error Frequency Timeline</span>
          </h3>
          <span className="text-[10px] font-mono text-slate-500">Per time bucket</span>
        </div>

        {error_frequency.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">No timestamped logs yet.</p>
        ) : (
          <div className="space-y-2">
            <div className="h-28 flex items-end gap-1.5 pt-2 border-b border-slate-800 pb-1">
              {error_frequency.slice(-14).map((pt) => {
                const total = pt.errors + pt.warnings + pt.info;
                const errPct = Math.round((pt.errors / maxBucketTotal) * 100);
                const warnPct = Math.round((pt.warnings / maxBucketTotal) * 100);
                const infoPct = Math.max(4, Math.round((pt.info / maxBucketTotal) * 100));
                return (
                  <div
                    key={pt.bucket}
                    className="flex-1 flex flex-col justify-end h-full group relative"
                    title={`${pt.bucket}\nErrors: ${pt.errors} | Warnings: ${pt.warnings} | Info: ${pt.info}`}
                  >
                    <div className="w-full flex flex-col justify-end rounded-t overflow-hidden bg-slate-950/60 h-full">
                      {pt.errors > 0 && (
                        <div className="w-full bg-rose-500/90" style={{ height: `${Math.max(8, errPct)}%` }} />
                      )}
                      {pt.warnings > 0 && (
                        <div className="w-full bg-amber-500/80" style={{ height: `${Math.max(6, warnPct)}%` }} />
                      )}
                      {pt.info > 0 && (
                        <div className="w-full bg-cyan-600/60" style={{ height: `${infoPct}%` }} />
                      )}
                      {total === 0 && <div className="w-full bg-slate-800 h-1" />}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{error_frequency[0]?.bucket.slice(11, 16) || 'start'}</span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Err</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-500" /> Warn</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-cyan-600" /> Info</span>
              </div>
              <span>{error_frequency[error_frequency.length - 1]?.bucket.slice(11, 16) || 'end'}</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Incident Severity Trends */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            <span>Incident Severity Distribution</span>
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            Analyzed: {status_distribution.ANALYZED || 0}
          </span>
        </div>

        <div className="space-y-2.5 pt-1">
          {severityRows.map((row) => {
            const count = severity_distribution[row.key] || 0;
            const pct = Math.round((count / totalSeverity) * 100);
            return (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className={row.textClass}>{row.key}</span>
                  <span className="text-slate-300">
                    {count} <span className="text-slate-500">({pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                  <div className={`h-full ${row.barClass} transition-all`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Service Health Monitoring */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-emerald-400" />
            <span>Service Health Monitoring</span>
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            {service_health.length} services
          </span>
        </div>

        {service_health.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">No services observed yet.</p>
        ) : (
          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {service_health.map((svc) => (
              <div
                key={svc.service}
                className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono font-semibold text-cyan-300 truncate">
                    {svc.service}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {svc.error_logs} err / {svc.total_logs} logs • {svc.incident_count} inc
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${getHealthBadge(
                    svc.health_status
                  )}`}
                >
                  {svc.health_status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
