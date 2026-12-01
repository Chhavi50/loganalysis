import React, { useState } from 'react';
import { History, Calendar } from 'lucide-react';
import type { LogBatchItem, LogEntry, LogUploadResponse } from '../../types';
import { LogInputPanel } from '../LogInputPanel';
import { LogTable } from '../LogTable';

interface LogExplorerPageProps {
  logs: LogEntry[];
  batches: LogBatchItem[];
  services: string[];
  loading: boolean;
  onUploadSuccess: (response: LogUploadResponse) => void;
  onLoadSample: (sampleName: string) => void;
  onFilterChange: (filters: {
    severity?: string;
    service?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
  }) => void;
}

export const LogExplorerPage: React.FC<LogExplorerPageProps> = ({
  logs,
  batches,
  services,
  loading,
  onUploadSuccess,
  onLoadSample,
  onFilterChange,
}) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const applyDateFilter = (start: string, end: string) => {
    onFilterChange({
      start_date: start || undefined,
      end_date: end || undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-white tracking-tight">Log Explorer &amp; Ingestion</h1>
        <p className="text-xs text-slate-400">
          Upload .log or .txt files (up to 10MB), review batch upload history, and inspect parsed log entries.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <LogInputPanel
            onUploadSuccess={onUploadSuccess}
            onLoadSample={onLoadSample}
            loading={loading}
          />
        </div>

        {/* Upload History */}
        <div className="lg:col-span-7 bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <span>Upload History</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-400">{batches.length} batch(es)</span>
          </div>

          {batches.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
              No files uploaded yet. Drop a log file or select a demo scenario on the left.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto border border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[10px] uppercase">
                  <tr>
                    <th className="py-2 px-3">File Name</th>
                    <th className="py-2 px-3">Lines</th>
                    <th className="py-2 px-3">Uploaded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {batches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 text-cyan-300">{b.filename}</td>
                      <td className="py-2 px-3 text-slate-300">{b.total_lines}</td>
                      <td className="py-2 px-3 text-slate-400">
                        {b.created_at.replace('T', ' ').slice(0, 19)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Timestamp Filter Bar */}
      <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
          <Calendar className="w-4 h-4 text-cyan-400" />
          <span>Timestamp Range:</span>
        </div>
        <input
          type="text"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            applyDateFilter(e.target.value, endDate);
          }}
          placeholder="From ISO (e.g. 2026-10-19T15:00)"
          className="px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 font-mono placeholder-slate-600 focus:outline-none focus:border-cyan-500"
        />
        <input
          type="text"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            applyDateFilter(startDate, e.target.value);
          }}
          placeholder="To ISO (e.g. 2026-10-19T16:00)"
          className="px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 font-mono placeholder-slate-600 focus:outline-none focus:border-cyan-500"
        />
        {(startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              applyDateFilter('', '');
            }}
            className="text-xs text-cyan-400 hover:text-cyan-300 underline"
          >
            Clear
          </button>
        )}
      </div>

      {/* Parsed Log Stream */}
      <LogTable
        logs={logs}
        loading={loading}
        onFilterChange={(f) =>
          onFilterChange({
            ...f,
            start_date: startDate || undefined,
            end_date: endDate || undefined,
          })
        }
        services={services}
      />
    </div>
  );
};
