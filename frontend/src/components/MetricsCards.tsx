import React from 'react';
import { Database, AlertCircle, AlertTriangle, Flame } from 'lucide-react';
import type { DashboardSummary } from '../types';

interface MetricsCardsProps {
  summary: DashboardSummary | null;
}

export const MetricsCards: React.FC<MetricsCardsProps> = ({ summary }) => {
  const totalLogs = summary?.total_logs ?? 0;
  const totalErrors = summary?.total_errors ?? 0;
  const totalWarnings = summary?.total_warnings ?? 0;
  const totalIncidents = summary?.total_incidents ?? 0;

  const metrics = [
    {
      label: 'Total Logs Processed',
      value: totalLogs.toLocaleString(),
      icon: Database,
      accentText: 'text-cyan-400',
      accentBg: 'bg-cyan-950/60 border-cyan-800/60',
    },
    {
      label: 'Error Count',
      value: totalErrors.toLocaleString(),
      icon: AlertCircle,
      accentText: 'text-rose-400',
      accentBg: 'bg-rose-950/60 border-rose-800/60',
    },
    {
      label: 'Warning Count',
      value: totalWarnings.toLocaleString(),
      icon: AlertTriangle,
      accentText: 'text-amber-400',
      accentBg: 'bg-amber-950/60 border-amber-800/60',
    },
    {
      label: 'Open Incidents',
      value: totalIncidents.toString(),
      icon: Flame,
      accentText: 'text-indigo-400',
      accentBg: 'bg-indigo-950/60 border-indigo-800/60',
    },
  ];

  return (
    <section aria-label="System Metrics Overview" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
      {metrics.map((m, idx) => {
        const IconComponent = m.icon;
        return (
          <div
            key={idx}
            className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between shadow-sm hover:border-slate-700 transition"
          >
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
                {m.label}
              </span>
              <div className={`text-2xl font-bold font-mono tracking-tight ${m.accentText}`}>
                {m.value}
              </div>
            </div>
            <div className={`p-2.5 rounded-lg border ${m.accentBg} ${m.accentText} flex-shrink-0`}>
              <IconComponent className="w-5 h-5" />
            </div>
          </div>
        );
      })}
    </section>
  );
};
