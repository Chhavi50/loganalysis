import { useState, useEffect, useCallback } from 'react';
import { IncidentDetailModal } from './components/IncidentDetailModal';
import { ConfirmModal } from './components/ConfirmModal';
import { OverviewPage } from './components/pages/OverviewPage';
import { LogExplorerPage } from './components/pages/LogExplorerPage';
import { IncidentsPage } from './components/pages/IncidentsPage';
import { ReportsPage } from './components/pages/ReportsPage';
import { ObservabilityPage } from './components/pages/ObservabilityPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { SecurityCenterPage } from './components/pages/SecurityCenterPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthLayout } from './components/auth/AuthLayout';
import { LoginPage } from './components/auth/LoginPage';
import { SignupPage } from './components/auth/SignupPage';
import { ForgotPasswordPage } from './components/auth/ForgotPasswordPage';
import { LandingPage } from './components/landing/LandingPage';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type {
  AnalyticsSnapshot,
  AssignableUser,
  DashboardSummary,
  HealthStatus,
  Incident,
  IncidentReport,
  LogBatchItem,
  LogEntry,
  LogUploadResponse,
  ObservabilitySnapshot,
  SecurityAlert,
  SecurityAlertStatus,
  SecuritySummary,
  ServiceHealthScoreItem,
  WorkflowExecutionResponse,
} from './types';
import {
  checkHealth,
  fetchDashboard,
  fetchIncidents,
  fetchBatches,
  fetchLogs,
  fetchReports,
  fetchAnalytics,
  fetchObservability,
  fetchAssignableUsers,
  fetchServicesHealth,
  fetchSecuritySummary,
  fetchSecurityAlerts,
  updateSecurityAlertStatus,
  assignIncident,
  unassignIncident,
  loadSampleLog,
  runInvestigation,
  retryIncidentReport,
  fetchIncidentReport,
  resetSystemData,
  UnauthorizedError,
} from './services/api';

function AuthenticatedDashboard() {
  const { user, logout, setUser } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [batches, setBatches] = useState<LogBatchItem[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [report, setReport] = useState<IncidentReport | null>(null);
  const [workflowResult, setWorkflowResult] = useState<WorkflowExecutionResponse | null>(null);
  const [observability, setObservability] = useState<ObservabilitySnapshot | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null);
  const [servicesHealth, setServicesHealth] = useState<ServiceHealthScoreItem[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<AssignableUser[]>([]);
  const [securitySummary, setSecuritySummary] = useState<SecuritySummary | null>(null);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>([]);

  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Refresh dashboard data without redundant health check
  const refreshDashboardData = useCallback(async () => {
    const [dashData, incData, batchData, logData, repData, obsData, analyticsData, svcHealthData, usersData, secSumData, secAlertsData] = await Promise.all([
      fetchDashboard(),
      fetchIncidents(),
      fetchBatches().catch(() => []),
      fetchLogs({ limit: 100 }),
      fetchReports().catch(() => []),
      fetchObservability().catch(() => null),
      fetchAnalytics().catch(() => null),
      fetchServicesHealth().catch(() => []),
      fetchAssignableUsers().catch(() => []),
      fetchSecuritySummary().catch(() => null),
      fetchSecurityAlerts().catch(() => []),
    ]);
    setSummary(dashData);
    setIncidents(incData);
    setBatches(batchData);
    setLogs(logData.logs);
    setReports(repData);
    setObservability(obsData);
    setAnalytics(analyticsData);
    setServicesHealth(svcHealthData);
    setAssignableUsers(usersData);
    setSecuritySummary(secSumData);
    setSecurityAlerts(secAlertsData);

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
  }, []);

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

    // 2. Fetch dashboard metrics, incidents, logs, analytics, and observability snapshot
    try {
      await refreshDashboardData();
    } catch (err: any) {
      if (err instanceof UnauthorizedError) {
        await logout();
        return;
      }
      console.error('Failed to load dashboard data:', err);
      setErrorMessage(err.message || 'Error loading dashboard data');
    } finally {
      setLoading(false);
    }
  }, [refreshDashboardData, logout]);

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
      if (result.report_status === 'FAILED') {
        setErrorMessage(
          `Analysis finished, but report generation failed: ${result.report_error || 'Unknown error'}`
        );
      }

      // Refresh incident list, summary, analytics, and observability snapshot
      const [updatedIncidents, updatedDash, updatedObs, updatedAnalytics] = await Promise.all([
        fetchIncidents(),
        fetchDashboard(),
        fetchObservability().catch(() => null),
        fetchAnalytics().catch(() => null),
      ]);
      setIncidents(updatedIncidents);
      setSummary(updatedDash);
      if (updatedObs) setObservability(updatedObs);
      if (updatedAnalytics) setAnalytics(updatedAnalytics);

      // Update selected incident state with latest status
      const updatedCurrent = updatedIncidents.find((i) => i.id === inc.id);
      if (updatedCurrent) {
        setSelectedIncident(updatedCurrent);
      }
    } catch (err: any) {
      setErrorMessage(`Investigation workflow failed: ${err.message}`);
    } finally {
      setInvestigatingId(null);
    }
  };

  // Retry report generation for an incident
  const handleRetryReport = async (inc: Incident) => {
    setInvestigatingId(inc.id);
    setErrorMessage(null);
    try {
      const result = await retryIncidentReport(inc.id);
      setWorkflowResult(result);
      if (result.report) {
        setReport(result.report);
      }
      if (result.report_status === 'FAILED') {
        setErrorMessage(`Report retry failed: ${result.report_error || 'Unknown error'}`);
      }
      await refreshDashboardData();
    } catch (err: any) {
      setErrorMessage(`Report retry failed: ${err.message}`);
    } finally {
      setInvestigatingId(null);
    }
  };

  // Assign or unassign an incident
  const handleAssignIncident = async (incidentId: string, targetUserId: string) => {
    try {
      const updatedAssignment = await assignIncident(incidentId, targetUserId);
      setIncidents((prev) =>
        prev.map((i) => (i.id === incidentId ? { ...i, assignment: updatedAssignment } : i))
      );
      setSelectedIncident((prev) =>
        prev && prev.id === incidentId ? { ...prev, assignment: updatedAssignment } : prev
      );
    } catch (err: any) {
      setErrorMessage(`Assignment failed: ${err.message}`);
    }
  };

  const handleUnassignIncident = async (incidentId: string) => {
    try {
      await unassignIncident(incidentId);
      setIncidents((prev) =>
        prev.map((i) => (i.id === incidentId ? { ...i, assignment: null } : i))
      );
      setSelectedIncident((prev) =>
        prev && prev.id === incidentId ? { ...prev, assignment: null } : prev
      );
    } catch (err: any) {
      setErrorMessage(`Unassign failed: ${err.message}`);
    }
  };

  const handleSecurityStatusChange = async (alertId: string, status: SecurityAlertStatus) => {
    try {
      const updated = await updateSecurityAlertStatus(alertId, status);
      setSecurityAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      const refreshedSummary = await fetchSecuritySummary().catch(() => null);
      if (refreshedSummary) setSecuritySummary(refreshedSummary);
    } catch (err: any) {
      setErrorMessage(`Failed to update security alert: ${err.message}`);
    }
  };

  // Load a built-in simulated demo scenario
  const handleLoadSample = async (sampleName: string) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const resp = await loadSampleLog(sampleName);
      await refreshDashboardData();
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
    await refreshDashboardData();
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
      setErrorMessage(`Purge failed: ${err.message}`);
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
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      user={user!}
      health={health}
      isConnected={isConnected}
      loading={loading}
      onRefresh={loadData}
      onLogout={() => void logout()}
      incidentCount={incidents.length}
      securityAlertCount={securitySummary?.total_alerts ?? securityAlerts.length}
    >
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

        {/* Separated Dedicated Pages */}
        {activeTab === 'overview' && (
          <OverviewPage
            summary={summary}
            analytics={analytics}
            servicesHealth={servicesHealth}
            incidents={incidents}
            batches={batches}
            securityAlertCount={securitySummary?.total_alerts ?? securityAlerts.length}
            loading={loading}
            onSelectIncident={handleSelectIncident}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'logs' && (
          <LogExplorerPage
            logs={logs}
            batches={batches}
            services={summary?.services_detected || []}
            loading={loading}
            onUploadSuccess={handleUploadSuccess}
            onLoadSample={handleLoadSample}
            onFilterChange={handleFilterChange}
          />
        )}

        {activeTab === 'incidents' && (
          <IncidentsPage
            incidents={incidents}
            onSelectIncident={handleSelectIncident}
            investigatingId={investigatingId}
            currentUserId={user?.id}
          />
        )}

        {activeTab === 'security' && (
          <SecurityCenterPage
            summary={securitySummary}
            alerts={securityAlerts}
            onStatusChange={handleSecurityStatusChange}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsPage
            reports={reports}
            incidents={incidents}
            onSelectIncident={handleSelectIncident}
            onRetryReport={handleRetryReport}
            investigatingId={investigatingId}
          />
        )}

        {activeTab === 'observability' && (
          <ObservabilityPage telemetry={observability} health={health} />
        )}

        {activeTab === 'settings' && user && (
          <SettingsPage
            user={user}
            health={health}
            onUserUpdated={setUser}
            onOpenResetModal={() => setShowResetModal(true)}
          />
        )}

      {/* Incident Detail Modal / Drawer */}
      <IncidentDetailModal
        incident={selectedIncident}
        report={report}
        workflowResult={workflowResult}
        isOpen={Boolean(selectedIncident)}
        onClose={handleCloseDetailModal}
        onInvestigate={handleInvestigate}
        onRetryReport={handleRetryReport}
        investigating={investigatingId === selectedIncident?.id}
        assignableUsers={assignableUsers}
        currentUserId={user?.id}
        onAssign={handleAssignIncident}
        onUnassign={handleUnassignIncident}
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
    </AppShell>
  );
}

function AuthGate() {
  const { user, authLoading } = useAuth();
  const [publicView, setPublicView] = useState<'landing' | 'login' | 'signup' | 'forgot'>('landing');

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#070a10] text-zinc-300 flex items-center justify-center gap-2 text-xs font-mono">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
        <span>Verifying authenticated session...</span>
      </div>
    );
  }

  if (!user) {
    if (publicView === 'landing') {
      return (
        <LandingPage
          onLogin={() => setPublicView('login')}
          onGetStarted={() => setPublicView('signup')}
        />
      );
    }

    return (
      <AuthLayout onBackHome={() => setPublicView('landing')}>
        {publicView === 'login' && (
          <LoginPage
            onSwitchToSignup={() => setPublicView('signup')}
            onSwitchToForgot={() => setPublicView('forgot')}
          />
        )}
        {publicView === 'signup' && (
          <SignupPage onSwitchToLogin={() => setPublicView('login')} />
        )}
        {publicView === 'forgot' && (
          <ForgotPasswordPage onBackToLogin={() => setPublicView('login')} />
        )}
      </AuthLayout>
    );
  }

  return <AuthenticatedDashboard />;
}

export function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

export default App;
