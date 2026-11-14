import React, { useState, useRef } from 'react';
import { UploadCloud, FileText, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import type { LogUploadResponse } from '../types';

interface LogUploadProps {
  onUploadSuccess: (response: LogUploadResponse) => void;
  loading: boolean;
}

export const LogUpload: React.FC<LogUploadProps> = ({ onUploadSuccess, loading }) => {
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    // Validation
    const validExtensions = ['.log', '.txt'];
    const hasValidExt = validExtensions.some(ext => file.name.toLowerCase().endsWith(ext));
    if (!hasValidExt) {
      setErrorMsg(`Unsupported file type: ${file.name}. Only .log and .txt files are allowed.`);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(`File size exceeds limit of 10MB (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/logs/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Upload failed' }));
        throw new Error(err.detail || 'Upload failed');
      }

      const data: LogUploadResponse = await res.json();
      setSuccessMsg(
        `Successfully ingested ${data.file_name}: parsed ${data.parsed_logs_count} log entries, isolated ${data.error_count} errors, created ${data.incidents_detected} incidents.`
      );
      onUploadSuccess(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to upload and parse log file');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 mb-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <UploadCloud className="w-4 h-4 text-cyan-400" />
          <span>Log Ingestion Agent</span>
        </h3>
        <span className="text-xs text-slate-400">Accepted: .log, .txt (Max 10MB)</span>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
          dragActive
            ? 'border-cyan-500 bg-cyan-950/20'
            : 'border-slate-700/80 hover:border-slate-600 bg-slate-950/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".log,.txt"
          onChange={handleChange}
          className="hidden"
          disabled={loading}
        />

        {loading ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
            <span className="text-sm text-slate-300 font-medium">Parsing and running anomaly detection...</span>
          </div>
        ) : (
          <>
            <div className="p-3 rounded-full bg-slate-800/80 border border-slate-700 text-cyan-400">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm text-slate-200 font-medium">
              Drag and drop log files here, or <span className="text-cyan-400 hover:underline">browse files</span>
            </p>
            <p className="text-xs text-slate-500">
              Preserves raw evidence lines, groups stack traces, and handles malformed rows gracefully
            </p>
          </>
        )}
      </div>

      {/* Error notification */}
      {errorMsg && (
        <div className="mt-3 p-3 rounded-lg bg-rose-950/50 border border-rose-800/60 text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Success notification */}
      {successMsg && (
        <div className="mt-3 p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/60 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
