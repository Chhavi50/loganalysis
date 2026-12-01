import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  AlertOctagon,
  AlertTriangle,
  Globe,
  Search,
  X,
  CheckCircle2,
  Download,
} from 'lucide-react';
import type { SecurityAlert, SecurityAlertStatus, SecuritySummary } from '../../types';
import { getSecurityReportDownloadUrl } from '../../services/api';

interface SecurityCenterPageProps {
  summary: SecuritySummary | null;
  alerts: SecurityAlert[];
  onStatusChange: (alertId: string, status: SecurityAlertStatus) => Promise<void>;
}

const CATEGORIES = [
  'Brute Force',
  'SQL Injection',
  'Cross-Site Scripting (XSS)',
  'Unauthorized Access',
  'Suspicious IP Activity',
  'Privilege Escalation',
];

const STATUSES: SecurityAlertStatus[] = ['New', 'Investigating', 'Resolved', 'False Positive'];

export const SecurityCenterPage: React.FC<SecurityCenterPageProps> = ({
  summary,
  alerts,
  onStatusChange,
}) => {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedAlert, setSelectedAlert] = useState<SecurityAlert | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (dateFilter && !a.timestamp.startsWith(dateFilter)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          a.category.toLowerCase().includes(q) ||
          a.service.toLowerCase().includes(q) ||
          (a.source_ip || '').toLowerCase().includes(q) ||
          a.sanitized_evidence.toLowerCase().includes(q) ||
          a.detection_rule.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [alerts, severityFilter, categoryFilter, statusFilter, dateFilter, search]);

  const handleStatusUpdate = async (alertId: string, newStatus: SecurityAlertStatus) => {
    setUpdatingId(alertId);
    try {
      await onStatusChange(alertId, newStatus);
      if (selectedAlert && selectedAlert.id === alertId) {
        setSelectedAlert({ ...selectedAlert, status: newStatus });
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return 'bg-rose-950/80 text-rose-300 border-rose-800';
      case 'HIGH':
        return 'bg-orange-950/80 text-orange-300 border-orange-800';
      case 'MEDIUM':
        return 'bg-amber-950/80 text-amber-300 border-amber-800';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const categoryEntries = Object.entries(summary?.category_distribution || {});
  const maxTrend = Math.max(1, ...(summary?.trends || []).map((t) => t.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Security Operations Center (SOC)</h1>
          <p className="text-xs text-slate-400">
            Explainable threat indicators extracted from your uploaded logs. Evidence is sanitized and requires analyst verification.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={getSecurityReportDownloadUrl('markdown')}
            download="security_report.md"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs border border-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export .MD</span>
          </a>
          <a
            href={getSecurityReportDownloadUrl('json')}
            download="security_report.json"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs border border-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5 text-violet-400" />
            <span>Export JSON</span>
          </a>
        </div>
      </div>

      {/* SOC KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Alerts</span>
            <ShieldAlert className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">{summary?.total_alerts ?? alerts.length}</div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Critical Alerts</span>
            <AlertOctagon className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-400">{summary?.critical_alerts ?? 0}</div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>High-Severity Alerts</span>
            <AlertTriangle className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-orange-400">{summary?.high_alerts ?? 0}</div>
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Suspicious IPs</span>
            <Globe className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-cyan-400">{summary?.suspicious_ip_count ?? 0}</div>
        </div>
      </div>

      {/* Category Distribution & Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-3">
          <h2 className="text-xs font-bold text-white">Alert Category Distribution</h2>
          {categoryEntries.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No security alerts detected yet.</p>
          ) : (
            <div className="space-y-2">
              {categoryEntries.map(([cat, count]) => {
                const pct = Math.round((count / Math.max(1, summary?.total_alerts || 1)) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-slate-300">{cat}</span>
                      <span className="text-violet-300">{count} ({pct}%)</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                      <div className="h-full bg-violet-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-3">
          <h2 className="text-xs font-bold text-white">Security Event Trends</h2>
          {!summary?.trends?.length ? (
            <p className="text-xs text-slate-500 py-6 text-center">No timestamped security events yet.</p>
          ) : (
            <div className="h-28 flex items-end gap-1.5 border-b border-slate-800 pb-1">
              {summary.trends.map((pt) => {
                const h = Math.max(10, Math.round((pt.count / maxTrend) * 100));
                return (
                  <div
                    key={pt.bucket}
                    className="flex-1 bg-violet-500/80 rounded-t"
                    style={{ height: `${h}%` }}
                    title={`${pt.bucket}: ${pt.count} alert(s)`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#0d121d] border border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search IP, rule, service, or evidence..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
        </div>
        <select
          aria-label="Filter security alerts by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          aria-label="Filter security alerts by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            aria-label="Filter security alerts by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Filter security alerts by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-200 font-mono"
          />
        </div>
      </div>

      {/* Alerts List */}
      <div className="bg-[#0d121d] border border-slate-800 rounded-xl overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No security alerts match the current filters. Upload logs containing auth, SQLi, XSS, or 401/403 events to inspect detections.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                onClick={() => setSelectedAlert(alert)}
                className="p-4 hover:bg-slate-800/30 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                    <span className={`px-2 py-0.5 rounded-full border font-bold ${getSeverityBadge(alert.severity)}`}>
                      {alert.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-violet-950/60 text-violet-300 border border-violet-800/70">
                      {alert.category}
                    </span>
                    <span className="text-cyan-300">{alert.service}</span>
                    {alert.source_ip && <span className="text-slate-400">IP: {alert.source_ip}</span>}
                    <span className="text-slate-500">{alert.detection_rule}</span>
                  </div>
                  <p className="text-xs text-slate-200 truncate">{alert.explanation}</p>
                  <p className="text-[11px] font-mono text-slate-400 truncate">
                    {alert.sanitized_evidence}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                  <select
                    aria-label={`Status for ${alert.id}`}
                    value={alert.status}
                    disabled={updatingId === alert.id}
                    onChange={(e) => void handleStatusUpdate(alert.id, e.target.value as SecurityAlertStatus)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alert Detail Modal */}
      {selectedAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedAlert(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-slate-100 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[10px] font-mono text-violet-400 uppercase">
                  {selectedAlert.detection_rule} • {selectedAlert.id}
                </div>
                <h3 className="text-base font-bold text-white">{selectedAlert.category}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Severity</span>
                <span>{selectedAlert.severity}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Service</span>
                <span className="text-cyan-300">{selectedAlert.service}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Source IP</span>
                <span>{selectedAlert.source_ip || 'N/A'}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Status</span>
                <span>{selectedAlert.status}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-400 block">
                Why Flagged
              </span>
              <p className="text-xs text-slate-200 leading-relaxed">{selectedAlert.explanation}</p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Sanitized Log Evidence
              </span>
              <pre className="p-3 rounded-lg bg-black/60 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all">
                {selectedAlert.sanitized_evidence}
              </pre>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 block">
                Recommended Investigation Steps (Manual Analyst Review)
              </span>
              <ul className="space-y-1 text-xs text-slate-300">
                {selectedAlert.recommended_steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
