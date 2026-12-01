import React from 'react';
import {
  Shield,
  Terminal,
  Cpu,
  AlertTriangle,
  Lock,
  Wrench,
  Activity,
  ArrowRight,
  CheckCircle2,
  FileText,
  Layers,
  Menu,
  X,
} from 'lucide-react';

interface LandingPageProps {
  onLogin: () => void;
  onGetStarted: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onLogin, onGetStarted }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const features = [
    {
      title: 'Intelligent Log Analysis',
      description:
        'Normalize ISO-8601, syslog, and bracketed logs while preserving multi-line stack traces and malformed lines safely.',
      icon: Terminal,
    },
    {
      title: 'AI-Powered Root Cause Analysis',
      description:
        'Coordinate Gemini or OpenAI with deterministic fallback to rank root-cause hypotheses backed by verified log evidence.',
      icon: Cpu,
    },
    {
      title: 'Automated Incident Detection',
      description:
        'Detect HTTP 5xx surges, exceptions, and sliding-window error spikes, clustering related failures by service and time.',
      icon: AlertTriangle,
    },
    {
      title: 'Security Threat Monitoring',
      description:
        'Identify brute-force attempts, SQL injection, XSS, 401/403 spikes, suspicious IPs, and privilege-escalation indicators.',
      icon: Lock,
    },
    {
      title: 'Smart Fix Recommendations',
      description:
        'Generate categorized configuration updates, code diffs, and verification checklists with strict human-approval safeguards.',
      icon: Wrench,
    },
    {
      title: 'Real-Time Observability',
      description:
        'Built-in OpenTelemetry distributed tracing, Prometheus metrics, structured JSON logs, and 0–100 service health scoring.',
      icon: Activity,
    },
  ];

  const steps = [
    { num: '01', title: 'Upload application logs', desc: 'Drag and drop .log or .txt files up to 10MB.' },
    { num: '02', title: 'Detect anomalies & security patterns', desc: 'Isolate operational incidents and suspicious threats.' },
    { num: '03', title: 'Investigate root causes using AI', desc: 'Correlate log evidence with real repository snippets.' },
    { num: '04', title: 'Generate actionable recommendations', desc: 'Review ranked hypotheses and human-approved fixes.' },
    { num: '05', title: 'Download detailed reports', desc: 'Export Markdown and JSON postmortem reports.' },
  ];

  const technologies = [
    'Python 3.13',
    'FastAPI',
    'React 19',
    'TypeScript',
    'SQLite',
    'Google Gemini',
    'OpenTelemetry',
    'Prometheus',
  ];

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070a10]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#home" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Shield className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <span className="text-sm font-bold text-white tracking-tight block">
                AI DevOps Agent
              </span>
              <span className="text-[10px] font-mono text-slate-400 block leading-none">
                SRE &amp; SOC Platform
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a href="#home" className="hover:text-white transition">Home</a>
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#security" className="hover:text-white transition">Security</a>
            <a href="#how-it-works" className="hover:text-white transition">How It Works</a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <button
              type="button"
              onClick={onLogin}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800/70 transition"
            >
              Login
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition flex items-center gap-1.5"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-[#0b101b] px-4 py-3 space-y-2 text-xs">
            <a href="#home" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-slate-300">Home</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-slate-300">Features</a>
            <a href="#security" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-slate-300">Security</a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block py-1.5 text-slate-300">How It Works</a>
            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button type="button" onClick={onLogin} className="flex-1 py-2 rounded-lg border border-slate-700 text-slate-200">
                Login
              </button>
              <button type="button" onClick={onGetStarted} className="flex-1 py-2 rounded-lg bg-sky-600 text-white font-semibold">
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-16 lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-mono text-cyan-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>Multi-Agent DevOps &amp; Cybersecurity Operations</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1]">
            Detect. Investigate. Secure. Resolve.
          </h1>

          <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-xl">
            An intelligent DevOps and cybersecurity platform that transforms application logs into actionable insights, detects suspicious activities and helps developers resolve incidents faster.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onGetStarted}
              className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold transition inline-flex items-center gap-2"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#features"
              className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs sm:text-sm font-medium border border-slate-800 transition"
            >
              Explore Features
            </a>
          </div>
        </div>

        {/* Hero Dashboard Preview */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0d121d] shadow-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-800 bg-[#090d16] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                SOC + SRE Command Center
              </span>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Pipeline</span>
                  <span className="text-xs font-mono font-semibold text-cyan-300">6 Active Agents</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Health Engine</span>
                  <span className="text-xs font-mono font-semibold text-emerald-400">0–100 Score</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Security Center</span>
                  <span className="text-xs font-mono font-semibold text-violet-300">6 Threat Rules</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-300">Multi-Agent Investigation Pipeline</span>
                  <span className="text-emerald-400">OTel Traced</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                  {['1. Ingestion', '2. Anomaly Det.', '3. Code Context', '4. RCA (LLM)', '5. Solutions', '6. Reporting'].map((a) => (
                    <div key={a} className="px-2 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                      <span className="truncate">{a}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-mono">Exports: Markdown (.md) &amp; JSON (.json)</span>
                <FileText className="w-4 h-4 text-sky-400" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="border-t border-slate-800/80 bg-[#090d16]/70 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">Capabilities</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Unified SRE &amp; Security Operations
            </h2>
            <p className="text-sm text-slate-400">
              Built to assist engineers from raw log ingestion to verified remediation without sacrificing safety or transparency.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-5 rounded-xl bg-[#0d121d] border border-slate-800/90 hover:border-slate-700 transition space-y-3"
                >
                  <div className="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-cyan-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{f.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-slate-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-wider text-sky-400">Workflow</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">How It Works</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {steps.map((s) => (
              <div key={s.num} className="p-4 rounded-xl bg-[#0d121d] border border-slate-800 space-y-2">
                <span className="text-xs font-mono font-bold text-cyan-400">{s.num}</span>
                <h3 className="text-xs font-semibold text-white">{s.title}</h3>
                <p className="text-[11px] text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Center Spotlight */}
      <section id="security" className="border-t border-slate-800/80 bg-[#090d16]/70 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="text-xs font-mono uppercase tracking-wider text-violet-400">
              Security Center
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Explainable Threat Detection from Real Application Logs
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every uploaded log is scanned for suspicious cybersecurity patterns—isolated from operational incidents, sanitized before display, and never auto-executed or auto-blocked.
            </p>
            <button
              type="button"
              onClick={onGetStarted}
              className="px-4 py-2 rounded-lg bg-violet-600/90 hover:bg-violet-500 text-white text-xs font-semibold transition inline-flex items-center gap-2"
            >
              <span>Launch Security Center</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              'Brute Force Detection',
              'SQL Injection Detection',
              'Cross-Site Scripting (XSS)',
              'Unauthorized Access (401/403)',
              'Suspicious IP Activity',
              'Privilege Escalation Indicators',
            ].map((rule) => (
              <div
                key={rule}
                className="p-3.5 rounded-xl bg-[#0d121d] border border-slate-800 flex items-center gap-2.5 text-xs text-slate-200"
              >
                <Layers className="w-4 h-4 text-violet-400 flex-shrink-0" />
                <span>{rule}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Technology Stack */}
      <section className="border-t border-slate-800/80 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Enterprise Technology Stack</h3>
            <p className="text-xs text-slate-400">Open, verifiable, and production-ready architecture.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {technologies.map((tech) => (
              <span
                key={tech}
                className="px-3 py-1 rounded-md bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#05070c] py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            <span>AI DevOps &amp; Cybersecurity Agent — Multi-Agent Log Intelligence</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#features" className="hover:text-slate-300">Features</a>
            <a href="#security" className="hover:text-slate-300">Security</a>
            <a href="#how-it-works" className="hover:text-slate-300">Workflow</a>
            <button type="button" onClick={onLogin} className="hover:text-slate-300">Login</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
