import React, { useState } from 'react';
import {
  LayoutDashboard,
  Terminal,
  Flame,
  ShieldAlert,
  FileText,
  Activity,
  Settings,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  RefreshCw,
  Wifi,
  WifiOff,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import type { HealthStatus, UserProfile } from '../../types';

export type NavTab =
  | 'overview'
  | 'logs'
  | 'incidents'
  | 'security'
  | 'reports'
  | 'observability'
  | 'settings';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile;
  health: HealthStatus | null;
  isConnected: boolean;
  loading: boolean;
  onRefresh: () => void;
  onLogout: () => void;
  incidentCount?: number;
  securityAlertCount?: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'logs', label: 'Log Explorer', icon: Terminal },
  { id: 'incidents', label: 'Incidents', icon: Flame },
  { id: 'security', label: 'Security Center', icon: ShieldAlert },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'observability', label: 'Observability', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  user,
  health,
  isConnected,
  loading,
  onRefresh,
  onLogout,
  incidentCount = 0,
  securityAlertCount = 0,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 px-2.5 py-4 space-y-1" aria-label="Primary Sidebar Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        const badge =
          item.id === 'incidents' && incidentCount > 0
            ? incidentCount
            : item.id === 'security' && securityAlertCount > 0
            ? securityAlertCount
            : null;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectTab(item.id);
              if (isMobile) setMobileOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition ${
              isActive
                ? 'bg-sky-500/15 text-cyan-300 border border-sky-500/30'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
            }`}
            title={collapsed && !isMobile ? item.label : undefined}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </div>
            {(!collapsed || isMobile) && badge !== null && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                  item.id === 'security'
                    ? 'bg-violet-950 text-violet-300 border border-violet-800/70'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100 flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-slate-800/80 bg-[#0b101b] transition-all duration-200 flex-shrink-0 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="h-14 px-3.5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center flex-shrink-0">
              <Shield className="w-4 h-4 text-cyan-400" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-xs font-bold text-white tracking-tight block truncate">
                  AI DevOps Agent
                </span>
                <span className="text-[10px] font-mono text-slate-500 block">Enterprise</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {renderNavLinks(false)}

        {/* Sidebar User Footer */}
        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {!collapsed && (
            <div className="px-2 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
              <div className="text-xs font-medium text-white truncate">{user.full_name}</div>
              <div className="text-[10px] font-mono text-slate-400 truncate">{user.email}</div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium border border-slate-800 transition"
            title="Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-full bg-[#0b101b] border-r border-slate-800 flex flex-col z-10">
            <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-white">AI DevOps Agent</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavLinks(true)}
            <div className="p-3 border-t border-slate-800">
              <div className="text-xs font-medium text-white mb-0.5">{user.full_name}</div>
              <div className="text-[10px] font-mono text-slate-400 mb-2">{user.email}</div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-14 border-b border-slate-800/80 bg-[#0b101b]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono truncate">
              <span className="hidden sm:inline">Workspace</span>
              <ChevronRight className="w-3.5 h-3.5 hidden sm:inline text-slate-600" />
              <span className="text-white font-sans font-semibold text-sm">{activeItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300">
              <span className="text-slate-500">AI:</span>
              <span className="text-cyan-300">
                {health?.llm_provider && health.llm_provider !== 'none'
                  ? health.llm_provider.toUpperCase()
                  : 'Fallback'}
              </span>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono ${
                isConnected
                  ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-300'
                  : 'bg-rose-950/50 border-rose-800/60 text-rose-300'
              }`}
            >
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span className="hidden sm:inline">{isConnected ? 'Healthy' : 'Offline'}</span>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs border border-slate-800 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};
