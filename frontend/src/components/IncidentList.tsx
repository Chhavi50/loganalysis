import React from 'react';
import { AlertCircle, Flame, Clock, ArrowRight, ShieldCheck, CheckCircle2, Cpu } from 'lucide-react';
import type { Incident, SeverityLevel } from '../types';

interface IncidentListProps {
  incidents: Incident[];
  selectedIncident: Incident | null;
  onSelectIncident: (incident: Incident) => void;
  onInvestigate: (incident: Incident) => void;
  investigatingId: string | null;
}

export const IncidentList: React.FC<IncidentListProps> = ({
  incidents,
  selectedIncident,
  onSelectIncident,
  onInvestigate,
  investigatingId
}) => {
  const getSeverityBadge = (severity: SeverityLevel) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-950/80 text-rose-400 border-rose-800/80';
      case 'HIGH':
        return 'bg-orange-950/80 text-orange-400 border-orange-800/80';
      case 'MEDIUM':
        return 'bg-amber-950/80 text-amber-400 border-amber-800/80';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ANALYZED':
        return {
          bg: 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60',
          icon: CheckCircle2,
          text: 'RCA COMPLETE'
        };
      case 'INVESTIGATING':
        return {
          bg: 'bg-cyan-950/60 text-cyan-400 border-cyan-800/60 animate-pulse',
          icon: Cpu,
          text: 'INVESTIGATING'
        };
      default:
        return {
          bg: 'bg-amber-950/60 text-amber-400 border-amber-800/60',
          icon: AlertCircle,
          text: 'NEW INCIDENT'
        };
    }
  };

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-amber-400" />
          <h3 className="text-sm font-semibold text-white">Detected Incidents ({incidents.length})</h3>
        </div>
        <span className="text-xs text-slate-400">Grouped by service & signature correlation</span>
      </div>

      {incidents.length === 0 ? (
        <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center">
          <ShieldCheck className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-400 font-medium">No incidents detected yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Load one of the demo samples above or upload an application log file.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {incidents.map((inc) => {
            const isSelected = selectedIncident?.id === inc.id;
            const isInvestigating = investigatingId === inc.id;
            const statusInfo = getStatusBadge(inc.status);
            const StatusIcon = statusInfo.icon;

            return (
              <div
                key={inc.id}
                className={`p-4 rounded-xl border transition cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-slate-800/90 border-cyan-500/80 shadow-md shadow-cyan-950/30'
                    : 'bg-slate-950/50 hover:bg-slate-800/50 border-slate-800'
                }`}
                onClick={() => onSelectIncident(inc)}
              >
                {/* Left column: Title & tags */}
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Severity */}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border font-mono ${getSeverityBadge(inc.severity)}`}>
                      {inc.severity}
                    </span>

                    {/* Status */}
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 font-mono ${statusInfo.bg}`}>
                      <StatusIcon className="w-3 h-3" />
                      <span>{statusInfo.text}</span>
                    </span>

                    {/* Service */}
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono border border-slate-700/80">
                      {inc.service}
                    </span>

                    {/* Detection Method */}
                    <span className="text-[10px] text-slate-500 font-mono">
                      method: {inc.detection_method}
                    </span>
                  </div>

                  <h4 className="text-sm font-semibold text-white tracking-tight">{inc.title}</h4>
                  <p className="text-xs text-slate-400 line-clamp-1">{inc.detection_reason}</p>

                  <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      <span>{inc.first_seen.split('T')[1]?.slice(0, 8) || inc.first_seen}</span>
                    </span>
                    <span>•</span>
                    <span className="text-rose-400 font-mono font-medium">{inc.error_count} error logs isolated</span>
                  </div>
                </div>

                {/* Right column: Action buttons */}
                <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onInvestigate(inc)}
                    disabled={isInvestigating}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium shadow-sm transition disabled:opacity-50"
                  >
                    {isInvestigating ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                        <span>Running Agents...</span>
                      </>
                    ) : (
                      <>
                        <Cpu className="w-3.5 h-3.5" />
                        <span>{inc.status === 'ANALYZED' ? 'Re-Analyze' : 'Run Multi-Agent RCA'}</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onSelectIncident(inc)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                    title="View Incident Workspace"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
