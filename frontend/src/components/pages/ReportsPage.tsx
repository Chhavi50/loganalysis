import React, { useState, useMemo } from 'react';
import { FileText, Search, Download, RotateCcw, Eye, CheckCircle2, AlertCircle, ShieldAlert } from 'lucide-react';
import type { Incident, IncidentReport } from '../../types';
import { getReportDownloadUrl, getSecurityReportDownloadUrl } from '../../services/api';

interface ReportsPageProps {
  reports: IncidentReport[];
  incidents: Incident[];
  onSelectIncident: (inc: Incident) => void;
  onRetryReport: (inc: Incident) => void;
  investigatingId: string | null;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  reports,
  incidents,
  onSelectIncident,
  onRetryReport,
  investigatingId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      if (dateFilter && !rep.generated_at.startsWith(dateFilter)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          rep.title.toLowerCase().includes(q) ||
          rep.service.toLowerCase().includes(q) ||
          rep.report_id.toLowerCase().includes(q) ||
          rep.incident_id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, searchQuery, dateFilter]);

  const reportIncidentIds = new Set(reports.map((r) => r.incident_id));
  const pendingIncidents = incidents.filter((i) => !reportIncidentIds.has(i.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Reports Center</h1>
          <p className="text-xs text-slate-400">
            Browse generated incident postmortem reports, export Markdown or JSON, and retry pending or failed reports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-violet-300 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            Security Report:
          </span>
          <a
            href={getSecurityReportDownloadUrl('markdown')}
            download="security_report.md"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] border border-slate-800"
          >
            .MD
          </a>
          <a
            href={getSecurityReportDownloadUrl('json')}
            download="security_report.json"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] border border-slate-800"
          >
            .JSON
          </a>
        </div>
      </div>

      {/* Search & Date Filter */}
      <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reports by title, service, report ID, or incident ID..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
        <input
          type="date"
          aria-label="Filter reports by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
        />
      </div>

      {/* Incident Reports List */}
      <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-400" />
            <span>Generated Incident Reports</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-400">{filteredReports.length} report(s)</span>
        </div>

        {filteredReports.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            No generated reports match your filter. Run Multi-Agent Analysis on an incident to generate a report.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((rep) => {
              const linkedIncident = incidents.find((i) => i.id === rep.incident_id);
              return (
                <div
                  key={rep.report_id}
                  className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-800/70">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>GENERATED</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-cyan-300 border border-slate-800">
                        {rep.service}
                      </span>
                      <span className="text-slate-400">{rep.report_id}</span>
                      <span className="text-slate-500">
                        {rep.generated_at.replace('T', ' ').slice(0, 19)}
                      </span>
                    </div>
                    <h3 className="text-xs font-semibold text-white truncate">{rep.title}</h3>
                    <p className="text-[11px] text-slate-400 line-clamp-1">{rep.executive_summary}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    {linkedIncident && (
                      <button
                        type="button"
                        onClick={() => onSelectIncident(linkedIncident)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] border border-slate-700 transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Open</span>
                      </button>
                    )}
                    <a
                      href={getReportDownloadUrl(rep.incident_id, 'markdown')}
                      download={`incident_report_${rep.incident_id}.md`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] border border-slate-700 transition"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-400" />
                      <span>.MD</span>
                    </a>
                    <a
                      href={getReportDownloadUrl(rep.incident_id, 'json')}
                      download={`incident_report_${rep.incident_id}.json`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] border border-slate-700 transition"
                    >
                      <Download className="w-3.5 h-3.5 text-indigo-400" />
                      <span>.JSON</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Incidents Pending / Failed Report Generation */}
      {pendingIncidents.length > 0 && (
        <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400" />
            <span>Incidents Without Reports ({pendingIncidents.length})</span>
          </h2>
          <div className="space-y-2">
            {pendingIncidents.map((inc) => (
              <div
                key={inc.id}
                className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-200 truncate">{inc.title}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {inc.service} • {inc.severity} • {inc.status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRetryReport(inc)}
                  disabled={investigatingId === inc.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${investigatingId === inc.id ? 'animate-spin' : ''}`} />
                  <span>{investigatingId === inc.id ? 'Generating...' : 'Generate / Retry'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
