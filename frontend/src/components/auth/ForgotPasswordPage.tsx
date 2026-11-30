import React, { useState } from 'react';
import { Loader2, AlertCircle, CheckCircle2, Mail, KeyRound, Lock, ArrowLeft } from 'lucide-react';
import { requestPasswordReset, confirmPasswordReset } from '../../services/api';

interface ForgotPasswordPageProps {
  onBackToLogin: () => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onBackToLogin }) => {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<{ message: string; note?: string | null } | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setInfo({ message: res.message, note: res.configuration_note });
    } catch (err: any) {
      setError(err.message || 'Unable to process reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!token.trim()) {
      setError('Please enter your reset token.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('New password must be at least 8 characters and include a letter and a number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await confirmPasswordReset({ token: token.trim(), new_password: newPassword });
      setInfo({ message: res.message });
    } catch (err: any) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#11141b] border border-zinc-800/90 p-7 shadow-xl space-y-5">
      <button
        type="button"
        onClick={onBackToLogin}
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to sign in</span>
      </button>

      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-white tracking-tight">
          {step === 'request' ? 'Reset your password' : 'Set a new password'}
        </h2>
        <p className="text-xs text-zinc-400">
          {step === 'request'
            ? 'Enter your email address to generate a time-limited reset token.'
            : 'Paste your reset token and choose a new password.'}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800/80 text-xs text-rose-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {info && (
        <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-800/70 text-xs text-emerald-200 space-y-1.5">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <span>{info.message}</span>
          </div>
          {info.note && (
            <p className="text-[11px] text-amber-300/90 font-mono pl-6">{info.note}</p>
          )}
        </div>
      )}

      {step === 'request' ? (
        <form onSubmit={handleRequest} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-xs font-medium text-zinc-300">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sre@company.com"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Request reset</span>}
          </button>
          <button
            type="button"
            onClick={() => { setStep('reset'); setError(null); setInfo(null); }}
            className="w-full text-center text-xs text-sky-400 hover:text-sky-300 transition"
          >
            Already have a reset token? Enter it here
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-token" className="block text-xs font-medium text-zinc-300">
              Reset token
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                id="reset-token"
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reset-new-pw" className="block text-xs font-medium text-zinc-300">
              New password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                id="reset-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters with a number"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Update password</span>}
          </button>
        </form>
      )}
    </div>
  );
};
