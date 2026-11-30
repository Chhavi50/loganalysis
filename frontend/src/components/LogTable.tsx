import React, { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, ChevronRight, Terminal, Loader2 } from 'lucide-react';
import type { LogEntry, LogLevel } from '../types';

interface LogTableProps {
  logs: LogEntry[];
  loading: boolean;
  onFilterChange: (filters: { severity?: string; service?: string; search?: string }) => void;
  services: string[];
}

export const LogTable: React.FC<LogTableProps> = ({ logs, loading, onFilterChange, services }) => {
  const [search, setSearch] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState('ALL');
  const [selectedService, setSelectedService] = useState('ALL');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearch(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onFilterChange({
        search: val,
        severity: selectedSeverity,
        service: selectedService
      });
    }, 250);
  };

  const handleSeverityTab = (sev: string) => {
    setSelectedSeverity(sev);
    onFilterChange({
      severity: sev,
      service: selectedService,
      search: search
    });
  };

  const handleServiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const svc = e.target.value;
    setSelectedService(svc);
    onFilterChange({
      service: svc,
      severity: selectedSeverity,
      search: search
    });
  };

  const getSeverityStyle = (sev: LogLevel) => {
    switch (sev) {
      case 'CRITICAL':
      case 'FATAL':
        return 'text-rose-400 bg-rose-950/80 border-rose-800';
      case 'ERROR':
        return 'text-rose-400 bg-rose-950/60 border-rose-800/60';
      case 'WARN':
      case 'WARNING':
        return 'text-amber-400 bg-amber-950/60 border-amber-800/60';
      case 'INFO':
        return 'text-cyan-400 bg-cyan-950/60 border-cyan-800/60';
      case 'DEBUG':
        return 'text-slate-400 bg-slate-800 border-slate-700';
      default:
        return 'text-slate-400 bg-slate-800 border-slate-700';
    }
  };

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 mb-8">
      {/* Title & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">Ingested Log Stream</h3>
          <span className="text-xs text-slate-500 font-mono">({logs.length} entries)</span>
          {loading && <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin ml-2" />}
        </div>

        {/* Severity Tabs */}
        <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
          {['ALL', 'ERROR', 'WARN', 'INFO'].map((sev) => (
            <button
              key={sev}
              onClick={() => handleSeverityTab(sev)}
              className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition ${
                selectedSeverity === sev
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        {/* Search */}
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={handleSearchChange}
            placeholder="Search log messages, exceptions, or tracebacks..."
            className="w-full pl-9 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition"
          />
        </div>

        {/* Service selector */}
        <div>
          <select
            value={selectedService}
            onChange={handleServiceChange}
            className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-cyan-500 transition"
          >
            <option value="ALL">All Services</option>
            {services.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {logs.length === 0 ? (
        <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
          No logs match current filter criteria.
        </div>
      ) : (
        <div className="border border-slate-800 rounded-lg overflow-hidden overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3 w-10"></th>
                <th className="py-2.5 px-3 w-16">Line</th>
                <th className="py-2.5 px-3 w-44">Timestamp</th>
                <th className="py-2.5 px-3 w-24">Severity</th>
                <th className="py-2.5 px-3 w-36">Service</th>
                <th className="py-2.5 px-3">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {logs.map((log) => {
                const isExpanded = expandedRowId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedRowId(isExpanded ? null : log.id)}
                      className="hover:bg-slate-800/40 cursor-pointer transition"
                    >
                      <td className="py-2 px-3 text-slate-500">
                        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </td>
                      <td className="py-2 px-3 text-slate-500 font-mono">#{log.line_number}</td>
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {log.timestamp ? log.timestamp.replace('T', ' ').slice(0, 19) : '-'}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border font-mono ${getSeverityStyle(log.severity)}`}>
                          {log.severity}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-cyan-400 font-mono">{log.service}</td>
                      <td className="py-2 px-3 text-slate-300 font-mono truncate max-w-md">
                        {log.message}
                      </td>
                    </tr>

                    {/* Expanded details */}
                    {isExpanded && (
                      <tr className="bg-slate-950/80">
                        <td colSpan={6} className="p-4 border-t border-slate-800">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span>Raw Evidence Line (Unaltered):</span>
                              <span>Log ID: {log.id}</span>
                            </div>
                            <pre className="p-3 rounded-lg bg-black/60 border border-slate-800 text-slate-300 text-xs overflow-x-auto leading-relaxed whitespace-pre-wrap">
                              {log.raw_log}
                            </pre>
                            {log.metadata && Object.keys(log.metadata).length > 0 && (
                              <div className="text-[11px] text-slate-400 pt-1">
                                <span className="font-semibold text-slate-300">Extracted Metadata: </span>
                                {JSON.stringify(log.metadata)}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
