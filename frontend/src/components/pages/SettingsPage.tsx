import React, { useState } from 'react';
import { User, Lock, Info, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { HealthStatus, UserProfile } from '../../types';
import { updateUserProfile, changeUserPassword } from '../../services/api';

interface SettingsPageProps {
  user: UserProfile;
  health: HealthStatus | null;
  onUserUpdated: (user: UserProfile) => void;
  onOpenResetModal: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  health,
  onUserUpdated,
  onOpenResetModal,
}) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const [themePref, setThemePref] = useState<'navy' | 'charcoal'>('navy');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      const updated = await updateUserProfile(fullName.trim());
      onUserUpdated(updated);
      setProfileMsg('Profile updated successfully.');
    } catch (err: any) {
      setProfileErr(err.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    setSavingPw(true);
    try {
      await changeUserPassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password changed successfully. Other sessions have been revoked.');
    } catch (err: any) {
      setPwErr(err.message || 'Failed to change password');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-lg font-bold text-white tracking-tight">Settings &amp; Account</h1>
        <p className="text-xs text-slate-400">
          Manage your profile, password security, workspace preferences, and application diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* User Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-400" />
            <span>User Profile</span>
          </h2>

          {profileMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileMsg}</span>
            </div>
          )}
          {profileErr && (
            <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{profileErr}</span>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="settings-name" className="block text-xs text-slate-300">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-xs text-slate-400">Email</span>
            <div className="px-3 py-2 rounded-lg bg-slate-950/50 border border-slate-800/80 text-xs font-mono text-slate-400">
              {user.email}
            </div>
          </div>

          <div className="text-[11px] font-mono text-slate-500">
            Account ID: {user.id} • Role: {user.role}
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Security & Password */}
        <form
          onSubmit={handleChangePassword}
          className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-violet-400" />
            <span>Security &amp; Password</span>
          </h2>

          {pwMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{pwMsg}</span>
            </div>
          )}
          {pwErr && (
            <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{pwErr}</span>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="settings-cur-pw" className="block text-xs text-slate-300">
              Current Password
            </label>
            <input
              id="settings-cur-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="settings-new-pw" className="block text-xs text-slate-300">
              New Password
            </label>
            <input
              id="settings-new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters with a number"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingPw}
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition disabled:opacity-50"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>

      {/* Application Information & Theme Preference */}
      <div className="bg-[#0d121d] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-400" />
          <span>Application Information &amp; Preferences</span>
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <span className="text-[10px] text-slate-500 block">Application</span>
            <span className="text-slate-200">{health?.app_name || 'AI DevOps Agent'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <span className="text-[10px] text-slate-500 block">Version</span>
            <span className="text-slate-200">{health?.version || '0.5.0'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <span className="text-[10px] text-slate-500 block">Environment</span>
            <span className="text-slate-200">{health?.environment || 'development'}</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <span className="text-[10px] text-slate-500 block">Max Upload</span>
            <span className="text-slate-200">{health?.max_upload_size_mb ?? 10} MB</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-300">Theme Preference:</span>
            <button
              type="button"
              onClick={() => setThemePref('navy')}
              className={`px-2.5 py-1 rounded border text-[11px] ${
                themePref === 'navy'
                  ? 'bg-sky-500/15 border-sky-500/40 text-cyan-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              Dark Navy
            </button>
            <button
              type="button"
              onClick={() => setThemePref('charcoal')}
              className={`px-2.5 py-1 rounded border text-[11px] ${
                themePref === 'charcoal'
                  ? 'bg-sky-500/15 border-sky-500/40 text-cyan-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              SOC Charcoal
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenResetModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-800/70 text-xs transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Purge Workspace Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};
