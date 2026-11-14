import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  FileText,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ChevronDown,
  Database,
  Key,
  Cpu,
  Layers,
  Sparkles,
} from 'lucide-react';
import type { LogUploadResponse } from '../types';
import { uploadLogFile } from '../services/api';

interface LogInputPanelProps {
  onUploadSuccess: (response: LogUploadResponse) => void;
  onLoadSample: (sampleName: string) => void;
  loading: boolean;
}

export const LogInputPanel: React.FC<LogInputPanelProps> = ({
  onUploadSuccess,
  onLoadSample,
  loading,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setDemoMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const demoScenarios = [
    {
      id: 'pool_exhaustion',
      title: '1. Database Pool Exhaustion',
      description: 'Connection pool timeout & cascading HTTP 503 errors',
      icon: Database,
    },
    {
      id: 'http500_auth_failures',
      title: '2. Authentication Failure (HTTP 500)',
      description: 'JWT signature verification error & keystore eviction',
      icon: Key,
    },
    {
      id: 'memory_leak_warning',
      title: '3. Memory Pressure / OOM',
      description: 'Cgroup 94% threshold spike & SIGKILL worker termination',
      icon: Cpu,
    },
    {
      id: 'production_mixed_sample',
      title: '4. Run Combined Demo (Full Traffic)',
      description: 'Simulates normal baseline traffic alongside cascading microservice failures',
      icon: Layers,
    },
  ];

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processSelectedFile = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    // Validate extension
    const validExtensions = ['.log', '.txt'];
    const hasValidExt = validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));
    if (!hasValidExt) {
      setErrorMsg(`Unsupported file: "${file.name}". Only .log and .txt files are accepted.`);
      return;
    }

    // Validate size (10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      setErrorMsg(`File size exceeds 10MB limit (${sizeMB}MB). Please upload a smaller log excerpt.`);
      return;
    }

    try {
      const result = await uploadLogFile(file);
      setSuccessMsg(
        `Ingested ${result.file_name}: ${result.parsed_logs_count} logs, ${result.error_count} errors, ${result.incidents_detected} incident(s) detected.`
      );
      onUploadSuccess(result);
    } catch (err: any) {
      setErrorMsg(err.message || 'Log file upload failed. Please verify format and try again.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const handleSelectScenario = (id: string) => {
    setDemoMenuOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    onLoadSample(id);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
      {/* Panel Header */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-cyan-400" />
            <span>Log Ingestion</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-400">.log, .txt (Max 10MB)</span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Upload application logs to automatically normalize traces, isolate errors, and cluster incidents.
        </p>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !loading && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2.5 ${
          dragActive
            ? 'border-cyan-500 bg-cyan-950/20'
            : 'border-slate-700/80 hover:border-slate-600 bg-slate-950/40'
        } ${loading ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".log,.txt"
          onChange={handleFileChange}
          className="hidden"
          disabled={loading}
        />

        {loading ? (
          <div className="flex flex-col items-center gap-2 py-3">
            <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
            <span className="text-xs text-slate-300 font-medium">
              Parsing logs & running anomaly detection...
            </span>
          </div>
        ) : (
          <>
            <div className="p-3 rounded-full bg-slate-800/80 border border-slate-700 text-cyan-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-200 font-medium">
                Drag and drop a log file here, or{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="text-cyan-400 hover:text-cyan-300 underline font-semibold focus:outline-none"
                >
                  browse files
                </button>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Preserves raw tracebacks, timestamps, and malformed rows
              </p>
            </div>
          </>
        )}
      </div>

      {/* Validation / API Error Feedback */}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800/80 text-xs text-rose-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      )}

      {/* Success Feedback */}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/60 text-xs text-emerald-300 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed">{successMsg}</span>
        </div>
      )}

      {/* Compact Demo Scenarios Dropdown Menu */}
      <div className="pt-2 border-t border-slate-800/80 relative" ref={menuRef}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-300">Need sample logs?</span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setDemoMenuOpen(!demoMenuOpen)}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition disabled:opacity-50"
              aria-expanded={demoMenuOpen}
              aria-haspopup="true"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Demo Scenarios</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${demoMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {demoMenuOpen && (
              <div className="absolute right-0 bottom-full mb-2 w-72 rounded-xl bg-slate-900 border border-slate-700 shadow-xl z-50 p-1 text-slate-100 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-2 border-b border-slate-800">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Simulated Failure Examples
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Runs through the live backend pipeline
                  </span>
                </div>

                <div className="py-1">
                  {demoScenarios.map((sc) => {
                    const Icon = sc.icon;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => handleSelectScenario(sc.id)}
                        disabled={loading}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-800 transition flex items-start gap-2.5 disabled:opacity-50"
                      >
                        <div className="p-1 rounded bg-slate-800 text-cyan-400 mt-0.5 flex-shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-200">{sc.title}</div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {sc.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
