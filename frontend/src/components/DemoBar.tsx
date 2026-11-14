import React from 'react';
import { Sparkles, Database, Layers, Key, AlertTriangle, PlayCircle } from 'lucide-react';

interface DemoBarProps {
  onLoadSample: (sampleName: string) => void;
  loading: boolean;
}

export const DemoBar: React.FC<DemoBarProps> = ({ onLoadSample, loading }) => {
  const sampleScenarios = [
    {
      id: 'database_timeout',
      label: 'DB Timeout',
      icon: Database,
      desc: 'OperationalError, socket timeout, circuit breaker',
      color: 'hover:border-rose-500/60 hover:bg-rose-950/30'
    },
    {
      id: 'pool_exhaustion',
      label: 'Pool Exhaustion',
      icon: Layers,
      desc: 'QueuePool limit reached, 503 ServiceUnavailable',
      color: 'hover:border-amber-500/60 hover:bg-amber-950/30'
    },
    {
      id: 'http500_auth_failures',
      label: 'Auth / 500 Cascade',
      icon: Key,
      desc: 'JWT SignatureVerificationError, keystore eviction',
      color: 'hover:border-purple-500/60 hover:bg-purple-950/30'
    },
    {
      id: 'memory_leak_warning',
      label: 'Memory Leak / OOM',
      icon: AlertTriangle,
      desc: 'MemoryError, cgroup 94% threshold, SIGKILL',
      color: 'hover:border-orange-500/60 hover:bg-orange-950/30'
    },
    {
      id: 'production_mixed_sample',
      label: 'Full Production Sim',
      icon: PlayCircle,
      desc: 'Multi-service traffic with normal + cascading failures',
      color: 'hover:border-cyan-500/60 hover:bg-cyan-950/30 font-semibold'
    }
  ];

  return (
    <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-900/40 rounded-xl p-4 mb-6 shadow-sm">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        {/* Banner Title */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-900/60 border border-indigo-700/60 text-indigo-300">
            <Sparkles className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">Instant Demo Scenarios</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800/60">
                1-Click Demonstrator
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Load realistic production failure traces to trigger full multi-agent ingestion, RCA, and remediation.
            </p>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {sampleScenarios.map((sc) => {
            const IconComponent = sc.icon;
            return (
              <button
                key={sc.id}
                onClick={() => onLoadSample(sc.id)}
                disabled={loading}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700/80 text-xs text-slate-200 transition disabled:opacity-50 ${sc.color}`}
                title={sc.desc}
              >
                <IconComponent className="w-3.5 h-3.5 text-slate-400" />
                <span>{sc.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
