import React from 'react';
import { Shield, RefreshCw, Trash2, Wifi, WifiOff, LogOut } from 'lucide-react';
import type { HealthStatus } from '../types';

interface NavbarProps {
  health: HealthStatus | null;
  isConnected: boolean;
  onRefresh: () => void;
  onOpenResetModal: () => void;
  loading: boolean;
  userName?: string;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  health,
  isConnected,
  onRefresh,
  onOpenResetModal,
  loading,
  userName,
  onLogout,
}) => {
  return (
    <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40 px-4 sm:px-6 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand: Logo, Name, MVP badge */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shadow-md shadow-cyan-600/20">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-white tracking-tight">AI DevOps Agent</h1>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 font-mono font-medium">
              MVP
            </span>
          </div>
        </div>

        {/* Right side: Real backend connection status & Refresh */}
        <div className="flex items-center gap-3">
          {/* Engine indicator (Offline rule-based vs Live LLM) */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800/80 border border-slate-700/80 text-[11px] text-slate-300">
            <span className="text-slate-400">Engine:</span>
            <span className="font-mono text-cyan-300">
              {health?.llm_provider && health.llm_provider !== 'none'
                ? `Live LLM (${health.llm_provider.toUpperCase()})`
                : 'Rule-Based (Offline)'}
            </span>
          </div>

          {/* Backend Connection Status: strictly checks isConnected */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-medium ${
              isConnected
                ? 'bg-emerald-950/60 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/60 border-rose-800/60 text-rose-300'
            }`}
            title={isConnected ? 'Backend API is connected & responsive' : 'Backend API is disconnected'}
          >
            {isConnected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <Wifi className="w-3 h-3 text-emerald-400" />
                <span>Connected</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                <WifiOff className="w-3 h-3 text-rose-400" />
                <span>Offline</span>
              </>
            )}
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition disabled:opacity-50"
            title="Refresh dashboard metrics & incidents"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {/* Secondary Action: Purge Database */}
          <button
            type="button"
            onClick={onOpenResetModal}
            disabled={loading}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 border border-transparent hover:border-rose-900/50 transition disabled:opacity-50"
            title="Clear all stored logs and incidents"
            aria-label="Clear all data"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {userName && onLogout && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
              <span className="hidden sm:inline text-xs text-slate-300 font-medium">{userName}</span>
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
