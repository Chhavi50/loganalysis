import React, { useState, useMemo } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle, User, Mail, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SignupPageProps {
  onSwitchToLogin: () => void;
}

export const SignupPage: React.FC<SignupPageProps> = ({ onSwitchToLogin }) => {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    if (score <= 1) return { label: 'Weak', color: 'bg-rose-500', width: '25%' };
    if (score === 2) return { label: 'Fair', color: 'bg-amber-500', width: '50%' };
    if (score === 3) return { label: 'Good', color: 'bg-sky-500', width: '75%' };
    return { label: 'Strong', color: 'bg-emerald-500', width: '100%' };
  }, [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('You must accept the Terms & Conditions to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      await register(fullName.trim(), email.trim(), password, acceptTerms);
    } catch (err: any) {
      setError(err.message || 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#11141b] border border-zinc-800/90 p-7 shadow-xl space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-white tracking-tight">Create your account</h2>
        <p className="text-xs text-zinc-400">
          Set up your private AI DevOps workspace in seconds.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-950/60 border border-rose-800/80 text-xs text-rose-200 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div className="space-y-1">
          <label htmlFor="signup-name" className="block text-xs font-medium text-zinc-300">
            Full name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <input
              id="signup-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
              required
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="signup-email" className="block text-xs font-medium text-zinc-300">
            Work email
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@company.com"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
              required
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="signup-password" className="block text-xs font-medium text-zinc-300">
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters with a number"
              className="w-full pl-9 pr-9 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-2 text-zinc-500 hover:text-zinc-300 p-0.5"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {password && (
            <div className="pt-1 space-y-1">
              <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                <div className={`h-full ${strength.color} transition-all`} style={{ width: strength.width }} />
              </div>
              <span className="text-[10px] font-mono text-zinc-400">
                Password strength: {strength.label}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="signup-confirm" className="block text-xs font-medium text-zinc-300">
            Confirm password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0a0c10] border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-sky-500 transition"
              required
            />
          </div>
        </div>

        <label className="flex items-start gap-2 text-xs text-zinc-400 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 rounded border-zinc-700 bg-zinc-900 text-sky-500 focus:ring-sky-500"
          />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creating account...</span>
            </>
          ) : (
            <span>Create account</span>
          )}
        </button>
      </form>

      <div className="pt-3 border-t border-zinc-800/80 text-center text-xs text-zinc-400">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="text-sky-400 hover:text-sky-300 font-medium transition"
        >
          Sign in
        </button>
      </div>
    </div>
  );
};
