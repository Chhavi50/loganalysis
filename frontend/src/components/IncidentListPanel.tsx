import React, { useState, useMemo } from 'react';
import { Flame, ShieldCheck, ArrowRight, Clock, Search, UserCheck } from 'lucide-react';
import type { Incident, SeverityLevel } from '../types';

interface IncidentListPanelProps {
  incidents: Incident[];
  onSelectIncident: (incident: Incident) => void;
  investigatingId: string | null;
  currentUserId?: string;
}

export const IncidentListPanel: React.FC<IncidentListPanelProps> = ({
  incidents,
  onSelectIncident,
  investigatingId,
  currentUserId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [assignmentFilter, setAssignmentFilter] = useState<'ALL' | 'MINE' | 'UNASSIGNED'>('ALL');

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (severityFilter !== 'ALL' && inc.severity !== severityFilter) {
        return false;
      }
      if (assignmentFilter === 'MINE' && inc.assignment?.assigned_to_user_id !== currentUserId) {
        return false;
      }
      if (assignmentFilter === 'UNASSIGNED' && inc.assignment) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          inc.title.toLowerCase().includes(q) ||
          inc.service.toLowerCase().includes(q) ||
          inc.detection_reason.toLowerCase().includes(q) ||
          inc.id.toLowerCase().includes(q) ||
          (inc.assignment?.assigned_to_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [incidents, searchQuery, severityFilter, assignmentFilter, currentUserId]);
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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ANALYZED':
        return 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60';
      case 'INVESTIGATING':
        return 'bg-cyan-950/60 text-cyan-300 border-cyan-800/60 animate-pulse';
      default:
        return 'bg-amber-950/60 text-amber-300 border-amber-800/60';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white tracking-tight">Detected Incidents</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono font-medium">
            {incidents.length}
          </span>
        </div>
        <span className="text-[11px] text-slate-400">Ranked by severity & impact</span>
      </div>

      {/* Searchable Incident History Bar */}
      {incidents.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search incidents by title, service, ID, or reason..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition"
            />
          </div>
          <select
            aria-label="Filter incidents by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select
            aria-label="Filter incidents by assignment"
            value={assignmentFilter}
            onChange={(e) => setAssignmentFilter(e.target.value as 'ALL' | 'MINE' | 'UNASSIGNED')}
            className="px-2.5 py-1.5 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition"
          >
            <option value="ALL">All Assignees</option>
            <option value="MINE">Assigned to me</option>
            <option value="UNASSIGNED">Unassigned</option>
          </select>
        </div>
      )}

      {/* Incidents List */}
      {incidents.length === 0 ? (
        <div className="py-12 px-6 border border-dashed border-slate-800 rounded-xl text-center">
          <ShieldCheck className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-300">No Incidents Detected</p>
          <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
            Upload an application log or load a simulated demo scenario on the left to start anomaly detection.
          </p>
        </div>
      ) : filteredIncidents.length === 0 ? (
        <div className="py-8 px-4 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
          No incidents match &quot;{searchQuery || severityFilter}&quot;.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredIncidents.map((inc) => {
            const isInvestigating = investigatingId === inc.id;

            return (
              <div
                key={inc.id}
                onClick={() => onSelectIncident(inc)}
                className="group p-4 rounded-xl border border-slate-800 bg-slate-950/50 hover:bg-slate-800/60 hover:border-slate-700 transition cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                {/* Left side: Badges & Info */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Severity Badge */}
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border font-mono ${getSeverityBadge(
                        inc.severity
                      )}`}
                    >
                      {inc.severity}
                    </span>

                    {/* Status Badge */}
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full border font-mono ${getStatusBadge(
                        isInvestigating ? 'INVESTIGATING' : inc.status
                      )}`}
                    >
                      {isInvestigating ? 'INVESTIGATING' : inc.status}
                    </span>

                    {/* Affected Service */}
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono border border-slate-700">
                      {inc.service}
                    </span>

                    {/* Evidence count */}
                    <span className="text-[11px] font-mono text-slate-400">
                      {inc.error_count} error {inc.error_count === 1 ? 'log' : 'logs'}
                    </span>
                  </div>

                  {/* Title */}
                  <h3 className="text-xs font-semibold text-white tracking-tight truncate group-hover:text-cyan-300 transition">
                    {inc.title}
                  </h3>

                  {/* Short Explanation */}
                  <p className="text-[11px] text-slate-400 line-clamp-1 leading-relaxed">
                    {inc.detection_reason}
                  </p>

                  {/* Timestamp & assignment metadata */}
                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 font-mono pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      <span>First seen: {inc.first_seen.split('T')[1]?.slice(0, 8) || inc.first_seen}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                        inc.assignment
                          ? 'bg-sky-950/40 text-sky-300 border-sky-800/60'
                          : 'bg-slate-900 text-slate-400 border-slate-800'
                      }`}
                    >
                      <UserCheck className="w-3 h-3" />
                      <span>
                        {inc.assignment ? `Assigned: ${inc.assignment.assigned_to_name}` : 'Unassigned'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Right side: View Details button */}
                <div className="flex items-center gap-2 flex-shrink-0 pt-2 md:pt-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectIncident(inc);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 group-hover:bg-cyan-600 group-hover:text-white text-slate-300 text-xs font-medium border border-slate-700 group-hover:border-cyan-500 transition"
                  >
                    <span>View Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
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
