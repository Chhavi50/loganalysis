import { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { MetricsCards } from './components/MetricsCards';
import { LogInputPanel } from './components/LogInputPanel';
import { IncidentListPanel } from './components/IncidentListPanel';
import { IncidentDetailModal } from './components/IncidentDetailModal';
import { ConfirmModal } from './components/ConfirmModal';
import { LogTable } from './components/LogTable';
import { ChevronDown, ChevronUp, Terminal, AlertTriangle } from 'lucide-react';
import type {
  DashboardSummary,
  HealthStatus,
  Incident,
  IncidentReport,
  LogEntry,
  LogUploadResponse,
  WorkflowExecutionResponse,
} from './types';
import {
  checkHealth,
  fetchDashboard,
  fetchIncidents,
  fetchLogs,
  loadSampleLog,
  runInvestigation,
  fetchIncidentReport,
  resetSystemData,
} from './services/api';

export function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [report, setReport] = useState<IncidentReport | null>(null);
  const [workflowResult, setWorkflowResult] = useState<WorkflowExecutionResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showLogInspector, setShowLogInspector] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load initial data and verify backend health
  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      // 1. Verify health status
      const healthData = await checkHealth();
      setHealth(healthData);
      setIsConnected(true);
    } catch (err: any) {
      console.warn('Backend health check failed:', err);
      setIsConnected(false);
      setHealth(null);
      setErrorMessage(
        'Unable to connect to the backend server (http://127.0.0.1:8000). Please ensure FastAPI is running.'
      );
      setLoading(false);
      return;
    }

    // 2. Fetch dashboard metrics, incidents, and logs
    try {
      const [dashData, incData, logData] = await Promise.all([
        fetchDashboard(),
        fetchIncidents(),
        fetchLogs({ limit: 100 }),
      ]);
      setSummary(dashData);
      setIncidents(incData);
      setLogs(logData.logs);

      // If an incident is currently selected, refresh its data in place
      setSelectedIncident((prevSelected) => {
        if (!prevSelected) return null;
        const refreshed = incData.find((i) => i.id === prevSelected.id);
        if (refreshed) {
          fetchIncidentReport(refreshed.id)
            .then((rep) => setReport(rep))
            .catch(() => {});
          return refreshed;
        }
        return prevSelected;
      });
    } catch (err: any) {
      console.error('Failed to load dashboard data:', err);
      setErrorMessage(err.message || 'Error loading dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);

    // Poll health check every 15 seconds to keep connection status real
    const interval = setInterval(() => {
      checkHealth()
        .then((h) => {
          setHealth(h);
          setIsConnected(true);
        })
        .catch(() => {
          setIsConnected(false);
        });
    }, 15000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [loadData]);

  // Handle selecting an incident to view details
  const handleSelectIncident = async (inc: Incident) => {
    setSelectedIncident(inc);
    setWorkflowResult(null);
    setReport(null);

    try {
      const rep = await fetchIncidentReport(inc.id);
      setReport(rep);
    } catch {
      // Not yet generated
    }
  };

  // Close the detail modal
  const handleCloseDetailModal = () => {
    setSelectedIncident(null);
  };

  // Run the multi-agent investigation pipeline for an incident
  const handleInvestigate = async (inc: Incident) => {
    setInvestigatingId(inc.id);
    try {
      const result = await runInvestigation(inc.id);
      setWorkflowResult(result);
      if (result.report) {
        setReport(result.report);
      }

      // Refresh incident list and summary
      const [updatedIncidents, updatedDash] = await Promise.all([
        fetchIncidents(),
        fetchDashboard(),
      ]);
      setIncidents(updatedIncidents);
      setSummary(updatedDash);

      // Update selected incident state with latest status
      const updatedCurrent = updatedIncidents.find((i) => i.id === inc.id);
      if (updatedCurrent) {
        setSelectedIncident(updatedCurrent);
      }
    } catch (err: any) {
      alert(`Investigation workflow failed: ${err.message}`);
    } finally {
      setInvestigatingId(null);
    }
  };

  // Load a built-in simulated demo scenario
  const handleLoadSample = async (sampleName: string) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const resp = await loadSampleLog(sampleName);
      await loadData();
      // Auto-open first detected incident if available
      if (resp.incidents && resp.incidents.length > 0) {
        handleSelectIncident(resp.incidents[0]);
      }
    } catch (err: any) {
      setErrorMessage(`Failed to load scenario "${sampleName}": ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Handle file upload success
  const handleUploadSuccess = async (resp: LogUploadResponse) => {
    await loadData();
    if (resp.incidents && resp.incidents.length > 0) {
      handleSelectIncident(resp.incidents[0]);
    }
  };

  // Handle purging database records (destructive action confirmed via modal)
  const handleConfirmReset = async () => {
    setPurging(true);
    try {
      await resetSystemData();
      setShowResetModal(false);
      setSelectedIncident(null);
      setReport(null);
      setWorkflowResult(null);
      await loadData();
    } catch (err: any) {
      alert(`Purge failed: ${err.message}`);
    } finally {
      setPurging(false);
    }
  };

  // Handle log filters
  const handleFilterChange = async (filters: { severity?: string; service?: string; search?: string }) => {
    try {
      const data = await fetchLogs({ ...filters, limit: 150 });
      setLogs(data.logs);
    } catch (err) {
      console.error('Filter error:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 font-sans selection:bg-cyan-500/30 selection:text-cyan-200 flex flex-col">
      {/* Top Navigation */}
      <Navbar
        health={health}
        isConnected={isConnected}
        onRefresh={loadData}
        onOpenResetModal={() => setShowResetModal(true)}
        loading={loading}
      />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex-1 w-full space-y-6">
        {/* Offline Banner if backend is disconnected */}
        {!isConnected && (
          <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-200 flex items-start gap-3 shadow-md">
            <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-rose-300">Backend Server Disconnected</h3>
              <p className="mt-0.5 leading-relaxed text-rose-200/90">
                Cannot communicate with the FastAPI backend at{' '}
                <code className="px-1 py-0.5 bg-rose-900/50 rounded font-mono">http://127.0.0.1:8000</code>.
                Make sure the backend is started using{' '}
                <code className="px-1 py-0.5 bg-rose-900/50 rounded font-mono">.\start-all.ps1</code> or uvicorn.
              </p>
            </div>
          </div>
        )}

        {/* Global Error Notice if any */}
        {errorMessage && isConnected && (
          <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-800 text-xs text-amber-200 flex items-center justify-between">
            <span>{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-amber-400 hover:text-amber-300 text-[11px] underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Summary Metrics Row: Exactly 4 Compact Metrics */}
        <MetricsCards summary={summary} />

        {/* Main Workspace: Two-Column Layout on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Log Ingestion (Upload + Demo dropdown) */}
          <section aria-label="Log Input" className="lg:col-span-5">
            <LogInputPanel
              onUploadSuccess={handleUploadSuccess}
              onLoadSample={handleLoadSample}
              loading={loading}
            />
          </section>

          {/* Right Panel: Detected Incidents */}
          <section aria-label="Incident Management" className="lg:col-span-7">
            <IncidentListPanel
              incidents={incidents}
              onSelectIncident={handleSelectIncident}
              investigatingId={investigatingId}
            />
          </section>
        </div>

        {/* Secondary Collapsible Section: Raw Ingested Log Stream */}
        <section aria-label="Log Stream Inspector" className="pt-2">
          <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/50">
            <button
              type="button"
              onClick={() => setShowLogInspector(!showLogInspector)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/40 transition"
              aria-expanded={showLogInspector}
            >
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" />
                <span>Raw Ingested Log Stream ({logs.length} entries)</span>
                <span className="text-[10px] font-normal text-slate-500">
                  — Inspect parsed logs & metadata
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span>{showLogInspector ? 'Hide Inspector' : 'Show Inspector'}</span>
                {showLogInspector ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showLogInspector && (
              <div className="p-4 border-t border-slate-800 bg-slate-900/80">
                <LogTable
                  logs={logs}
                  loading={loading}
                  onFilterChange={handleFilterChange}
                  services={summary?.services_detected || []}
                />
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Incident Detail Modal / Drawer */}
      <IncidentDetailModal
        incident={selectedIncident}
        report={report}
        workflowResult={workflowResult}
        isOpen={Boolean(selectedIncident)}
        onClose={handleCloseDetailModal}
        onInvestigate={handleInvestigate}
        investigating={investigatingId === selectedIncident?.id}
      />

      {/* Confirmation Modal for Database Purge */}
      <ConfirmModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onConfirm={handleConfirmReset}
        title="Purge Database Records?"
        message="This will remove all stored log entries, clustered incidents, and investigation reports from SQLite. This action cannot be undone."
        confirmLabel="Purge All Records"
        loading={purging}
      />

      {/* Minimal Clean Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/80 py-4 px-6 text-center text-xs text-slate-500 font-mono">
        AI DevOps Agent • Multi-Agent Intelligent Log Monitoring & Root Cause Analysis • MVP
      </footer>
    </div>
  );
}

export default App;
