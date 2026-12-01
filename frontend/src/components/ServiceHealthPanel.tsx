import React, { useState } from 'react';
import { HeartPulse, ShieldCheck, AlertTriangle, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import type { ServiceHealthScoreItem } from '../types';

interface ServiceHealthPanelProps {
  services: ServiceHealthScoreItem[];
  loading?: boolean;
}

export const ServiceHealthPanel: React.FC<ServiceHealthPanelProps> = ({ services, loading }) => {
  const [selectedService, setSelectedService] = useState<ServiceHealthScoreItem | null>(null);

  if (loading && services.length === 0) {
    return (
      <section aria-label="Service Health Scores" className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="text-xs text-slate-400 font-mono">Loading service health scores...</div>
      </section>
    );
  }

  if (services.length === 0) return null;

  const getStatusStyle = (status: ServiceHealthScoreItem['health_status']) => {
    switch (status) {
      case 'HEALTHY':
        return {
          badge: 'bg-emerald-950/70 text-emerald-300 border-emerald-800/80',
          bar: 'bg-emerald-500',
          icon: ShieldCheck,
        };
      case 'DEGRADED':
        return {
          badge: 'bg-amber-950/70 text-amber-300 border-amber-800/80',
          bar: 'bg-amber-500',
          icon: AlertTriangle,
        };
      default:
        return {
          badge: 'bg-rose-950/80 text-rose-300 border-rose-800/80',
          bar: 'bg-rose-500',
          icon: AlertCircle,
        };
    }
  };

  return (
    <section aria-label="Service Health Scores" className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white tracking-tight">Service Health Scores</h2>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono">
            {services.length}
          </span>
        </div>
        <span className="text-[11px] text-slate-400">
          Click a service for 24h scoring explanation &amp; actions
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {services.map((svc) => {
          const style = getStatusStyle(svc.health_status);
          const Icon = style.icon;
          return (
            <button
              key={svc.service_name}
              type="button"
              onClick={() => setSelectedService(svc)}
              className="text-left p-4 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/40 transition space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-semibold text-cyan-300 truncate">
                  {svc.service_name}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${style.badge}`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{svc.health_status}</span>
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] text-slate-400">Health Score</span>
                  <span className="text-lg font-bold font-mono text-white">
                    {svc.health_score}
                    <span className="text-xs font-normal text-slate-500">/100</span>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${style.bar} transition-all`}
                    style={{ width: `${svc.health_score}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[10px] font-mono text-slate-400">
                <div>
                  <span className="block text-slate-500">Incidents</span>
                  <span className="text-slate-200 font-semibold">{svc.total_incidents}</span>
                </div>
                <div>
                  <span className="block text-slate-500">Critical</span>
                  <span className="text-rose-300 font-semibold">{svc.critical_incidents}</span>
                </div>
                <div>
                  <span className="block text-slate-500">Errors</span>
                  <span className="text-amber-300 font-semibold">{svc.recent_error_count}</span>
                </div>
              </div>

              <div className="text-[10px] font-mono text-slate-500 truncate">
                Last incident:{' '}
                {svc.last_incident_timestamp
                  ? svc.last_incident_timestamp.replace('T', ' ').slice(0, 19)
                  : 'None'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Individual Service Health Detail Modal */}
      {selectedService && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedService(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-5 space-y-4 text-slate-100 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Service Health Breakdown ({selectedService.window_hours}h window)
                </span>
                <h3 className="text-base font-bold text-white font-mono">
                  {selectedService.service_name} — {selectedService.health_score}/100 ({selectedService.health_status})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                aria-label="Close service health details"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scoring Explanation */}
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 block">
                Why Score Changed
              </span>
              <p className="text-xs text-slate-200 leading-relaxed">{selectedService.explanation}</p>
            </div>

            {/* Severity & Penalty Breakdown */}
            <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
              {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => (
                <div key={sev} className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800">
                  <div className="text-[10px] text-slate-400">{sev}</div>
                  <div className="text-sm font-bold text-white">
                    {selectedService.severity_breakdown[sev] || 0}
                  </div>
                  <div className="text-[10px] text-rose-400">
                    -{selectedService.penalty_breakdown[sev] || 0} pts
                  </div>
                </div>
              ))}
            </div>

            {/* Affecting Incidents */}
            {selectedService.affecting_incidents.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Incidents Affecting Score ({selectedService.affecting_incidents.length})
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedService.affecting_incidents.map((inc) => (
                    <div
                      key={inc.id}
                      className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-200 truncate">{inc.title}</span>
                      <span className="font-mono text-[11px] text-rose-400 flex-shrink-0">
                        {inc.severity} (-{inc.penalty_points})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Actions */}
            <div className="space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 block">
                Suggested Actions to Improve Health
              </span>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {selectedService.suggested_actions.map((act, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
