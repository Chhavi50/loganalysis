import React from 'react';
import { Shield, Terminal, Activity, Cpu, Wrench, FileText, CheckCircle2 } from 'lucide-react';

interface AuthLayoutProps {
  children: React.ReactNode;
  onBackHome?: () => void;
}

const pipelineSteps = [
  { name: '01. Log Ingestion', detail: 'Multi-format parsing & traceback grouping', icon: Terminal },
  { name: '02. Anomaly Detection', detail: 'Sliding-window spike & cluster isolation', icon: Activity },
  { name: '03. Code Context', detail: 'Grounded repository symbol retrieval', icon: Cpu },
  { name: '04. Root Cause Analysis', detail: 'Ranked hypotheses & verified evidence', icon: CheckCircle2 },
  { name: '05. Solution Generation', detail: 'Safe patches requiring human approval', icon: Wrench },
  { name: '06. Incident Reporting', detail: 'Executive summaries & MD/JSON exports', icon: FileText },
];

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, onBackHome }) => {
  return (
    <div className="min-h-screen bg-[#0a0c10] text-zinc-100 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand & Architecture Panel */}
      <div className="hidden lg:flex lg:col-span-6 flex-col justify-between p-10 xl:p-14 border-r border-zinc-800/80 bg-[#0d1017]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
            <Shield className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <span className="text-sm font-semibold tracking-tight text-white block">
              AI DevOps Agent
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              Enterprise SRE &amp; Observability Platform
            </span>
          </div>
        </div>

        <div className="space-y-6 max-w-lg">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Multi-Agent Incident Investigation
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-white leading-tight">
              From raw production logs to verified root cause in seconds.
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Coordinate six specialized agents to detect anomalies, retrieve grounded code context, rank hypotheses with transparent confidence, and generate exportable postmortems.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {pipelineSteps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.name}
                  className="p-3 rounded-lg bg-zinc-900/70 border border-zinc-800/90 flex items-start gap-2.5"
                >
                  <Icon className="w-4 h-4 text-sky-400 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 font-mono">{step.name}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{step.detail}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 border-t border-zinc-800/80 pt-5">
          <span>OpenTelemetry + Prometheus</span>
          <span>HttpOnly Session Security</span>
        </div>
      </div>

      {/* Right Auth Form Container */}
      <div className="lg:col-span-6 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs text-zinc-400 hover:text-zinc-200 font-mono transition"
            >
              ← Back to Home
            </button>
          )}
          <div className="flex lg:hidden items-center gap-2.5 pb-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Shield className="w-4 h-4 text-sky-400" />
            </div>
            <span className="text-sm font-semibold text-white">AI DevOps Agent</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
};
