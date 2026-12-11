'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  User,
  KeyRound,
  Shield,
  Laptop,
  Bell,
  Palette,
  Database,
  CheckCircle2,
  AlertCircle,
  Download,
  LogOut,
  Trash2,
  Volume2,
  Sparkles,
  Eye,
  EyeOff,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  Smartphone,
  Moon,
  Sun,
  Monitor,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { Avatar, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { isAuthError, openAuthModal } from '@/lib/authPrompt';
import { playNotificationChime } from '@/lib/sound';
import { useTheme, type ThemePreference } from '@/components/ThemeProvider';
import { SixDigitCodeInput } from '@/components/account/SixDigitCodeInput';

type TabId =
  | 'account'
  | 'profile'
  | 'security'
  | 'sessions'
  | 'privacy'
  | 'notifications'
  | 'appearance'
  | 'data';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'account', label: 'Account & Handle', icon: User },
  { id: 'profile', label: 'Profile', icon: Sparkles },
  { id: 'security', label: 'Password & 2FA', icon: KeyRound },
  { id: 'sessions', label: 'Sessions & Activity', icon: Laptop },
  { id: 'privacy', label: 'Privacy & Drops', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'data', label: 'Data & Danger Zone', icon: Database },
];

interface OverviewData {
  account: {
    id: string;
    maskedEmail: string;
    emailVerified: boolean;
    status: string;
    totpEnabled: boolean;
    backupCodesRemaining: number;
    lastUsernameChangedAt: string | null;
    nextUsernameChangeAt: string | null;
    canChangeUsername: boolean;
    deactivatedAt: string | null;
    deletionScheduledFor: string | null;
    createdAt: string;
  };
  profile: {
    username: string;
    displayName: string;
    bio: string;
    avatarUrl: string | null;
  };
  settings: {
    allowDirectMessages: 'EVERYONE' | 'CONNECTIONS_ONLY' | 'NOBODY';
    emailNotifications: boolean;
    notifyComments: boolean;
    notifyReplies: boolean;
    notifyReactions: boolean;
    notifyConnections: boolean;
    notifyMessages: boolean;
    isPrivateAccount: boolean;
    dropsVisibility: 'EVERYONE' | 'FOLLOWERS' | 'CLOSE_FRIENDS';
    loginAlertsEnabled: boolean;
    themePreference: ThemePreference;
  };
  securityHealth: {
    score: number;
    checks: Array<{ key: string; label: string; passed: boolean; points: number }>;
  };
  sessions: Array<{
    id: string;
    deviceLabel: string;
    ipAddress: string;
    lastActiveAt: string;
    createdAt: string;
    isCurrent: boolean;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    summary: string;
    ipAddress: string;
    createdAt: string;
  }>;
}

function ToggleRow({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[var(--echo-text)]">{label}</div>
        {description && <div className="text-xs text-[var(--echo-text-muted)] mt-0.5">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--echo-primary)]/40 ${
          checked ? 'bg-[var(--echo-primary)]' : 'bg-[var(--echo-border)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--echo-surface)] shadow transition duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function evaluatePasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
  if (classes >= 3) score += 1;
  if (classes === 4 && pw.length >= 10) score += 1;
  return score;
}

export default function SettingsPage() {
  const { preference, setThemePreference } = useTheme();
  const [tab, setTab] = useState<TabId>('account');
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [data, setData] = useState<OverviewData | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Username change flow
  const [newUsername, setNewUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
    normalized?: string;
  }>({ checking: false });
  const [usernameOtpMeta, setUsernameOtpMeta] = useState<{
    sent: boolean;
    expiresAt: string | null;
    maskedEmail: string;
    error: string | null;
    loading: boolean;
  }>({ sent: false, expiresAt: null, maskedEmail: '', error: null, loading: false });

  // Profile editor
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change flow
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwStep, setPwStep] = useState<'form' | 'otp' | 'done'>('form');
  const [pwOtpMeta, setPwOtpMeta] = useState<{
    expiresAt: string | null;
    maskedEmail: string;
    error: string | null;
    loading: boolean;
  }>({ expiresAt: null, maskedEmail: '', error: null, loading: false });

  // 2FA setup
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [totpToken, setTotpToken] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [disable2faPw, setDisable2faPw] = useState('');
  const [disable2faOtp, setDisable2faOtp] = useState<{
    sent: boolean;
    expiresAt: string | null;
    maskedEmail: string;
    error: string | null;
    loading: boolean;
  }>({ sent: false, expiresAt: null, maskedEmail: '', error: null, loading: false });

  // Logout all sessions OTP
  const [logoutAllOtp, setLogoutAllOtp] = useState<{
    open: boolean;
    expiresAt: string | null;
    maskedEmail: string;
    error: string | null;
    loading: boolean;
  }>({ open: false, expiresAt: null, maskedEmail: '', error: null, loading: false });

  // Deactivate / Delete flow
  const [dangerMode, setDangerMode] = useState<'DEACTIVATE' | 'DELETE' | null>(null);
  const [dangerPassword, setDangerPassword] = useState('');
  const [dangerOtp, setDangerOtp] = useState<{
    sent: boolean;
    expiresAt: string | null;
    maskedEmail: string;
    error: string | null;
    loading: boolean;
  }>({ sent: false, expiresAt: null, maskedEmail: '', error: null, loading: false });

  function showToast(type: 'ok' | 'err', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<OverviewData>('/api/account/overview');
      setData(res);
      setAuthed(true);
      setDisplayName(res.profile.displayName || '');
      setBio(res.profile.bio || '');
      setNewUsername(res.profile.username || '');
      if (res.settings.themePreference) {
        setThemePreference(res.settings.themePreference);
      }
    } catch (err) {
      if (isAuthError(err)) {
        setAuthed(false);
      }
    } finally {
      setLoading(false);
    }
  }, [setThemePreference]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Debounced username availability check
  useEffect(() => {
    if (!data) return;
    const trimmed = newUsername.trim().toLowerCase();
    if (!trimmed || trimmed === data.profile.username) {
      setUsernameStatus({ checking: false });
      return;
    }
    setUsernameStatus({ checking: true });
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch<{ available: boolean; normalized: string; reason?: string }>(
          `/api/account/username/check?username=${encodeURIComponent(trimmed)}`
        );
        setUsernameStatus({
          checking: false,
          available: res.available,
          normalized: res.normalized,
          reason: res.reason,
        });
      } catch {
        setUsernameStatus({ checking: false });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [newUsername, data]);

  async function requestOtp(action: string) {
    return apiFetch<{ ok: boolean; maskedEmail: string; expiresAt: string; cooldownSeconds: number }>(
      '/api/account/verification/request',
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    );
  }

  async function handleStartUsernameOtp() {
    setUsernameOtpMeta((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await requestOtp('USERNAME_CHANGE');
      setUsernameOtpMeta({
        sent: true,
        expiresAt: res.expiresAt,
        maskedEmail: res.maskedEmail,
        error: null,
        loading: false,
      });
    } catch (err: any) {
      setUsernameOtpMeta((m) => ({
        ...m,
        loading: false,
        error: err.message || 'Could not send verification code',
      }));
      showToast('err', err.message || 'Could not send verification code');
    }
  }

  async function handleConfirmUsernameChange(code: string) {
    setUsernameOtpMeta((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await apiFetch<{ ok: boolean; username: string }>('/api/account/username/change', {
        method: 'POST',
        body: JSON.stringify({ newUsername, code }),
      });
      showToast('ok', `Username updated to @${res.username}`);
      setUsernameOtpMeta({ sent: false, expiresAt: null, maskedEmail: '', error: null, loading: false });
      await loadOverview();
    } catch (err: any) {
      setUsernameOtpMeta((m) => ({
        ...m,
        loading: false,
        error: err.message || 'Invalid verification code',
      }));
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio }),
      });
      showToast('ok', 'Profile saved');
      await loadOverview();
    } catch (err: any) {
      showToast('err', err.message || 'Could not save profile');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleStartPasswordOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      showToast('err', 'Enter your current password');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('err', 'New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      showToast('err', 'New password must be at least 8 characters');
      return;
    }
    setPwOtpMeta((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await requestOtp('PASSWORD_CHANGE');
      setPwOtpMeta({
        expiresAt: res.expiresAt,
        maskedEmail: res.maskedEmail,
        error: null,
        loading: false,
      });
      setPwStep('otp');
    } catch (err: any) {
      setPwOtpMeta((m) => ({ ...m, loading: false }));
      showToast('err', err.message || 'Could not send verification code');
    }
  }

  async function handleCompletePasswordChange(code: string) {
    setPwOtpMeta((m) => ({ ...m, loading: true, error: null }));
    try {
      await apiFetch('/api/account/password/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, code }),
      });
      setPwStep('done');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('ok', 'Password changed and other devices signed out');
      await loadOverview();
    } catch (err: any) {
      setPwOtpMeta((m) => ({
        ...m,
        loading: false,
        error: err.message || 'Could not update password',
      }));
    }
  }

  async function updatePreference(patch: Partial<OverviewData['settings']>) {
    if (!data) return;
    const prev = data.settings;
    setData({ ...data, settings: { ...data.settings, ...patch } });
    try {
      await apiFetch('/api/account/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      showToast('ok', 'Preferences saved');
    } catch (err: any) {
      setData({ ...data, settings: prev });
      showToast('err', err.message || 'Failed to save preference');
    }
  }

  async function handleSetup2fa() {
    try {
      const res = await apiFetch<{ secret: string; otpauthUri: string }>('/api/account/2fa/setup', {
        method: 'POST',
      });
      setTotpSetup(res);
      setBackupCodes(null);
    } catch (err: any) {
      showToast('err', err.message || 'Failed to initialize 2FA');
    }
  }

  async function handleEnable2fa(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ ok: boolean; backupCodes: string[] }>('/api/account/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ token: totpToken }),
      });
      setBackupCodes(res.backupCodes);
      setTotpSetup(null);
      setTotpToken('');
      showToast('ok', 'Two-factor authentication enabled');
      await loadOverview();
    } catch (err: any) {
      showToast('err', err.message || 'Invalid authenticator code');
    }
  }

  async function handleStartDisable2fa() {
    if (!disable2faPw) {
      showToast('err', 'Enter your current password first');
      return;
    }
    setDisable2faOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await requestOtp('DISABLE_2FA');
      setDisable2faOtp({
        sent: true,
        expiresAt: res.expiresAt,
        maskedEmail: res.maskedEmail,
        error: null,
        loading: false,
      });
    } catch (err: any) {
      setDisable2faOtp((m) => ({ ...m, loading: false }));
      showToast('err', err.message || 'Could not send verification code');
    }
  }

  async function handleConfirmDisable2fa(code: string) {
    setDisable2faOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      await apiFetch('/api/account/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disable2faPw, code }),
      });
      setDisable2faPw('');
      setDisable2faOtp({ sent: false, expiresAt: null, maskedEmail: '', error: null, loading: false });
      showToast('ok', 'Two-factor authentication disabled');
      await loadOverview();
    } catch (err: any) {
      setDisable2faOtp((m) => ({ ...m, loading: false, error: err.message || 'Failed to disable 2FA' }));
    }
  }

  async function handleRevokeSession(id: string) {
    try {
      await apiFetch(`/api/account/sessions/${id}/revoke`, { method: 'POST' });
      showToast('ok', 'Session signed out');
      await loadOverview();
    } catch (err: any) {
      showToast('err', err.message || 'Could not revoke session');
    }
  }

  async function handleStartLogoutAll() {
    setLogoutAllOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await requestOtp('LOGOUT_ALL');
      setLogoutAllOtp({
        open: true,
        expiresAt: res.expiresAt,
        maskedEmail: res.maskedEmail,
        error: null,
        loading: false,
      });
    } catch (err: any) {
      setLogoutAllOtp((m) => ({ ...m, loading: false }));
      showToast('err', err.message || 'Could not send verification code');
    }
  }

  async function handleConfirmLogoutAll(code: string) {
    setLogoutAllOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await apiFetch<{ ok: boolean; revokedCount: number }>('/api/account/sessions/revoke-all', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setLogoutAllOtp({ open: false, expiresAt: null, maskedEmail: '', error: null, loading: false });
      showToast('ok', `Signed out ${res.revokedCount} other session(s)`);
      await loadOverview();
    } catch (err: any) {
      setLogoutAllOtp((m) => ({ ...m, loading: false, error: err.message || 'Invalid code' }));
    }
  }

  async function handleDownloadData() {
    try {
      const payload = await apiFetch<Record<string, unknown>>('/api/account/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `echo-data-${data?.profile.username || 'export'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('ok', 'Your ECHO data archive is downloading');
    } catch (err: any) {
      showToast('err', err.message || 'Could not export data');
    }
  }

  async function handleStartDangerOtp(mode: 'DEACTIVATE' | 'DELETE') {
    if (!dangerPassword) {
      showToast('err', 'Enter your password first');
      return;
    }
    setDangerMode(mode);
    setDangerOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      const res = await requestOtp(mode === 'DELETE' ? 'DELETE_ACCOUNT' : 'DEACTIVATE_ACCOUNT');
      setDangerOtp({
        sent: true,
        expiresAt: res.expiresAt,
        maskedEmail: res.maskedEmail,
        error: null,
        loading: false,
      });
    } catch (err: any) {
      setDangerOtp((m) => ({ ...m, loading: false }));
      showToast('err', err.message || 'Could not send verification code');
    }
  }

  async function handleConfirmDanger(code: string) {
    if (!dangerMode) return;
    setDangerOtp((m) => ({ ...m, loading: true, error: null }));
    try {
      await apiFetch('/api/account/deactivate', {
        method: 'POST',
        body: JSON.stringify({ mode: dangerMode, password: dangerPassword, code }),
      });
      window.location.href = '/auth/login';
    } catch (err: any) {
      setDangerOtp((m) => ({ ...m, loading: false, error: err.message || 'Verification failed' }));
    }
  }

  const pwStrength = evaluatePasswordStrength(newPassword);
  const strengthLabels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto pb-16 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--echo-text)]">Account &amp; Security</h1>
            <p className="text-sm text-[var(--echo-text-muted)] mt-1">
              Manage your identity, verification codes, sessions, privacy, and ECHO preferences.
            </p>
          </div>
          {data && (
            <Link
              href={`/profile/${data.profile.username}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-text)] hover:border-[var(--echo-primary)] transition-colors"
            >
              <span>View @{data.profile.username}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {toast && (
          <div
            role="status"
            className={`fixed bottom-20 sm:bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg border text-sm font-medium animate-fade-in ${
              toast.type === 'ok'
                ? 'bg-[var(--echo-surface)] border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--echo-surface)] border-red-500/40 text-red-600'
            }`}
          >
            {toast.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{toast.text}</span>
          </div>
        )}

        {loading ? (
          <div className="grid md:grid-cols-[240px_1fr] gap-6">
            <div className="h-72 rounded-2xl bg-[var(--echo-surface)] border border-[var(--echo-border)] animate-pulse" />
            <div className="h-96 rounded-2xl bg-[var(--echo-surface)] border border-[var(--echo-border)] animate-pulse" />
          </div>
        ) : !authed || !data ? (
          <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-10 text-center space-y-4">
            <ShieldCheck className="w-10 h-10 mx-auto text-[var(--echo-primary)]" />
            <h2 className="text-lg font-semibold text-[var(--echo-text)]">Sign in to manage your account</h2>
            <p className="text-sm text-[var(--echo-text-muted)] max-w-md mx-auto">
              Account security settings, handle changes, and active sessions require an authenticated session.
            </p>
            <Button onClick={() => openAuthModal({ reason: 'Sign in to manage your ECHO account settings.' })}>
              Sign in or create account
            </Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-[240px_1fr] gap-6 items-start">
            {/* Category Sidebar / Mobile horizontal bar */}
            <nav
              aria-label="Settings categories"
              className="flex md:flex-col gap-1.5 overflow-x-auto pb-2 md:pb-0 md:sticky md:top-20"
            >
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all min-h-[44px] ${
                      active
                        ? 'text-white shadow-sm'
                        : 'text-[var(--echo-text-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-surface)]'
                    }`}
                    style={
                      active
                        ? { background: 'var(--echo-gradient)' }
                        : undefined
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Active Panel */}
            <div className="space-y-6 min-w-0">
              {/* ACCOUNT & HANDLE */}
              {tab === 'account' && (
                <>
                  {/* Security Health Score Banner */}
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--echo-primary)]">
                          <ShieldCheck className="w-4 h-4" />
                          Security Health Score
                        </div>
                        <h2 className="text-lg font-bold text-[var(--echo-text)]">
                          {data.securityHealth.score >= 85
                            ? 'Strong account protection'
                            : data.securityHealth.score >= 50
                            ? 'Good — a few upgrades recommended'
                            : 'Needs attention'}
                        </h2>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-2xl font-extrabold tabular-nums text-[var(--echo-text)]">
                            {data.securityHealth.score}%
                          </div>
                          <div className="text-[11px] text-[var(--echo-text-muted)]">Protection index</div>
                        </div>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5 mt-4">
                      {data.securityHealth.checks.map((c) => (
                        <div
                          key={c.key}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-xs"
                        >
                          <span className="flex items-center gap-2 text-[var(--echo-text)]">
                            {c.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                            {c.label}
                          </span>
                          {!c.passed && c.key === 'totpEnabled' && (
                            <button
                              type="button"
                              onClick={() => setTab('security')}
                              className="text-[var(--echo-primary)] font-semibold hover:underline"
                            >
                              Enable
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Masked Signup Email */}
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--echo-text)]">Signup Email</h3>
                        <p className="text-xs text-[var(--echo-text-muted)]">
                          All 6-digit security verification codes are delivered exclusively to this address.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {data.account.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                    <div className="px-4 py-3 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm font-mono text-[var(--echo-text)]">
                      {data.account.maskedEmail}
                    </div>
                  </div>

                  {/* Username Change + Live Preview */}
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--echo-text)]">Change Username</h3>
                        <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                          3–20 lowercase letters, numbers, underscores, or periods. Cooldown: 14 days.
                        </p>
                      </div>
                      {data.account.nextUsernameChangeAt && (
                        <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          <Clock className="w-3.5 h-3.5" />
                          Available {new Date(data.account.nextUsernameChangeAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="grid lg:grid-cols-[1fr_260px] gap-5 items-start">
                      <div className="space-y-3">
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--echo-text-muted)]">
                            @
                          </span>
                          <input
                            type="text"
                            value={newUsername}
                            disabled={!data.account.canChangeUsername || usernameOtpMeta.sent}
                            onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                            className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)] disabled:opacity-60"
                            placeholder="your_new_handle"
                          />
                        </div>

                        {usernameStatus.checking && (
                          <p className="text-xs text-[var(--echo-text-muted)]">Checking availability...</p>
                        )}
                        {!usernameStatus.checking && usernameStatus.available === true && (
                          <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> @{usernameStatus.normalized} is available!
                          </p>
                        )}
                        {!usernameStatus.checking && usernameStatus.available === false && (
                          <p className="text-xs text-red-600 font-medium flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" /> {usernameStatus.reason}
                          </p>
                        )}

                        {!usernameOtpMeta.sent ? (
                          <Button
                            type="button"
                            disabled={
                              !data.account.canChangeUsername ||
                              usernameStatus.available !== true ||
                              usernameOtpMeta.loading
                            }
                            onClick={handleStartUsernameOtp}
                          >
                            {usernameOtpMeta.loading ? 'Sending code...' : 'Request 6-digit email code'}
                          </Button>
                        ) : (
                          <div className="p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-bg)] space-y-3">
                            <SixDigitCodeInput
                              maskedEmail={usernameOtpMeta.maskedEmail || data.account.maskedEmail}
                              expiresAt={usernameOtpMeta.expiresAt}
                              loading={usernameOtpMeta.loading}
                              error={usernameOtpMeta.error}
                              onComplete={handleConfirmUsernameChange}
                              onResend={handleStartUsernameOtp}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setUsernameOtpMeta({
                                  sent: false,
                                  expiresAt: null,
                                  maskedEmail: '',
                                  error: null,
                                  loading: false,
                                })
                              }
                              className="text-xs text-[var(--echo-text-muted)] hover:underline"
                            >
                              Cancel handle change
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Handle-change live post preview */}
                      <div className="rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] p-3.5 space-y-2">
                        <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--echo-text-muted)]">
                          Live Handle Preview
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Avatar alt={newUsername || data.profile.username} fallback={newUsername || data.profile.username} src={data.profile.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--echo-text)] truncate">
                              {data.profile.displayName || `@${newUsername || data.profile.username}`}
                            </div>
                            <div className="text-[11px] text-[var(--echo-text-muted)] truncate">
                              @{newUsername || data.profile.username} · just now
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-[var(--echo-text-muted)]">
                          Your old handle @{data.profile.username} will be held for 14 days and redirect automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* PROFILE */}
              {tab === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-5"
                >
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--echo-text)]">Public Profile</h2>
                    <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                      Customize how you appear across posts, Drops, and Echo Match.
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <Avatar alt={data.profile.username} fallback={data.profile.username} src={data.profile.avatarUrl} size="lg" />
                    <div>
                      <div className="text-sm font-semibold text-[var(--echo-text)]">@{data.profile.username}</div>
                      <Link
                        href={`/profile/${data.profile.username}`}
                        className="text-xs text-[var(--echo-primary)] hover:underline"
                      >
                        Change avatar on profile page →
                      </Link>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1 text-[var(--echo-text)]">Display Name</label>
                    <input
                      type="text"
                      maxLength={50}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1 text-[var(--echo-text)]">Bio</label>
                    <textarea
                      rows={3}
                      maxLength={300}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Share what resonates with you..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-primary)]"
                    />
                    <div className="text-right text-[11px] text-[var(--echo-text-muted)] mt-1">{bio.length}/300</div>
                  </div>

                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save profile'}
                  </Button>
                </form>
              )}

              {/* PASSWORD & 2FA */}
              {tab === 'security' && (
                <>
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-5">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--echo-text)]">Change Password</h2>
                      <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                        Requires your current password and a 6-digit code sent to {data.account.maskedEmail}.
                        Changing your password signs out all other devices.
                      </p>
                    </div>

                    {pwStep === 'form' && (
                      <form onSubmit={handleStartPasswordOtp} className="space-y-4 max-w-md">
                        <div>
                          <label className="block text-xs font-medium mb-1 text-[var(--echo-text)]">
                            Current password
                          </label>
                          <div className="relative">
                            <input
                              type={showPw ? 'text' : 'password'}
                              required
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPw((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--echo-text-muted)]"
                            >
                              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium mb-1 text-[var(--echo-text)]">
                            New password
                          </label>
                          <input
                            type={showPw ? 'text' : 'password'}
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm"
                          />
                          {newPassword && (
                            <div className="mt-2 space-y-1">
                              <div className="grid grid-cols-4 gap-1">
                                {[0, 1, 2, 3].map((idx) => (
                                  <div
                                    key={idx}
                                    className={`h-1.5 rounded-full ${
                                      idx < pwStrength ? strengthColors[pwStrength] : 'bg-[var(--echo-border)]'
                                    }`}
                                  />
                                ))}
                              </div>
                              <p className="text-[11px] text-[var(--echo-text-muted)]">
                                Strength: {strengthLabels[pwStrength]} · Use 8+ chars with upper, lower, number/symbol.
                              </p>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-medium mb-1 text-[var(--echo-text)]">
                            Confirm new password
                          </label>
                          <input
                            type={showPw ? 'text' : 'password'}
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm"
                          />
                        </div>

                        <Button type="submit" disabled={pwOtpMeta.loading}>
                          {pwOtpMeta.loading ? 'Sending code...' : 'Continue & verify via email'}
                        </Button>
                      </form>
                    )}

                    {pwStep === 'otp' && (
                      <div className="max-w-md space-y-4 p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-bg)]">
                        <SixDigitCodeInput
                          maskedEmail={pwOtpMeta.maskedEmail || data.account.maskedEmail}
                          expiresAt={pwOtpMeta.expiresAt}
                          loading={pwOtpMeta.loading}
                          error={pwOtpMeta.error}
                          onComplete={handleCompletePasswordChange}
                          onResend={() => handleStartPasswordOtp({ preventDefault: () => {} } as any)}
                        />
                        <button
                          type="button"
                          onClick={() => setPwStep('form')}
                          className="text-xs text-[var(--echo-text-muted)] hover:underline"
                        >
                          ← Back to password fields
                        </button>
                      </div>
                    )}

                    {pwStep === 'done' && (
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-sm text-emerald-700 dark:text-emerald-300 font-medium">
                          <CheckCircle2 className="w-5 h-5" />
                          Password updated! All other devices were signed out.
                        </div>
                        <button
                          type="button"
                          onClick={() => setPwStep('form')}
                          className="text-xs font-semibold underline"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Two-Factor Authentication */}
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--echo-text)] flex items-center gap-2">
                          <Smartphone className="w-4 h-4 text-[var(--echo-primary)]" />
                          Two-Factor Authentication (Authenticator App)
                        </h3>
                        <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                          Protect your account with TOTP codes from 1Password, Google Authenticator, or Authy.
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          data.account.totpEnabled
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--echo-bg)] text-[var(--echo-text-muted)] border border-[var(--echo-border)]'
                        }`}
                      >
                        {data.account.totpEnabled ? 'Enabled' : 'Off'}
                      </span>
                    </div>

                    {!data.account.totpEnabled && !totpSetup && (
                      <Button type="button" onClick={handleSetup2fa}>
                        Set up Authenticator App
                      </Button>
                    )}

                    {totpSetup && (
                      <form onSubmit={handleEnable2fa} className="space-y-4 p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-bg)]">
                        <p className="text-xs text-[var(--echo-text-muted)]">
                          Scan this setup key in your authenticator app, or enter the secret manually:
                        </p>
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                              totpSetup.otpauthUri
                            )}`}
                            alt="2FA QR Code"
                            className="w-36 h-36 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-1.5"
                          />
                          <div className="space-y-2 flex-1 min-w-0">
                            <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--echo-text-muted)]">
                              Manual Setup Key
                            </div>
                            <code className="block p-2.5 rounded-lg bg-[var(--echo-surface)] border border-[var(--echo-border)] text-xs font-mono break-all">
                              {totpSetup.secret}
                            </code>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 max-w-xs">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={totpToken}
                            onChange={(e) => setTotpToken(e.target.value.replace(/\D/g, ''))}
                            placeholder="6-digit app code"
                            className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-sm tabular-nums"
                          />
                          <Button type="submit">Verify &amp; Enable</Button>
                        </div>
                      </form>
                    )}

                    {backupCodes && (
                      <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="text-sm font-semibold text-[var(--echo-text)]">Save your backup codes</div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(backupCodes.join('\n'));
                              setCopiedBackup(true);
                              setTimeout(() => setCopiedBackup(false), 2000);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--echo-primary)]"
                          >
                            {copiedBackup ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedBackup ? 'Copied' : 'Copy all'}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {backupCodes.map((c) => (
                            <code
                              key={c}
                              className="px-2.5 py-1.5 rounded-lg bg-[var(--echo-surface)] border border-[var(--echo-border)] text-xs font-mono text-center"
                            >
                              {c}
                            </code>
                          ))}
                        </div>
                      </div>
                    )}

                    {data.account.totpEnabled && (
                      <div className="space-y-3 pt-2 border-t border-[var(--echo-border)]">
                        <p className="text-xs text-[var(--echo-text-muted)]">
                          Backup codes remaining: <strong>{data.account.backupCodesRemaining}</strong>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 max-w-md">
                          <input
                            type="password"
                            value={disable2faPw}
                            onChange={(e) => setDisable2faPw(e.target.value)}
                            placeholder="Current password to disable 2FA"
                            className="flex-1 px-3 py-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-xs"
                          />
                          <Button type="button" variant="secondary" onClick={handleStartDisable2fa}>
                            Disable 2FA
                          </Button>
                        </div>
                        {disable2faOtp.sent && (
                          <div className="max-w-md p-4 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)]">
                            <SixDigitCodeInput
                              maskedEmail={disable2faOtp.maskedEmail}
                              expiresAt={disable2faOtp.expiresAt}
                              loading={disable2faOtp.loading}
                              error={disable2faOtp.error}
                              onComplete={handleConfirmDisable2fa}
                              onResend={handleStartDisable2fa}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* SESSIONS & ACTIVITY */}
              {tab === 'sessions' && (
                <>
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h2 className="text-lg font-semibold text-[var(--echo-text)]">Active Sessions &amp; Devices</h2>
                        <p className="text-xs text-[var(--echo-text-muted)]">
                          Devices currently signed in to your ECHO account.
                        </p>
                      </div>
                      {data.sessions.length > 1 && (
                        <Button type="button" variant="secondary" onClick={handleStartLogoutAll}>
                          <LogOut className="w-3.5 h-3.5 mr-1.5" />
                          Log out everywhere else
                        </Button>
                      )}
                    </div>

                    {logoutAllOtp.open && (
                      <div className="p-4 rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-bg)]">
                        <SixDigitCodeInput
                          maskedEmail={logoutAllOtp.maskedEmail}
                          expiresAt={logoutAllOtp.expiresAt}
                          loading={logoutAllOtp.loading}
                          error={logoutAllOtp.error}
                          onComplete={handleConfirmLogoutAll}
                          onResend={handleStartLogoutAll}
                        />
                      </div>
                    )}

                    <div className="divide-y divide-[var(--echo-border)]">
                      {data.sessions.map((s) => (
                        <div key={s.id} className="py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--echo-text)]">
                                {s.deviceLabel}
                              </span>
                              {s.isCurrent && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  This device
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                              IP {s.ipAddress} · Last active {new Date(s.lastActiveAt).toLocaleString()}
                            </div>
                          </div>
                          {!s.isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(s.id)}
                              className="px-3 py-1.5 rounded-lg border border-[var(--echo-border)] text-xs font-medium text-red-600 hover:bg-red-500/10 transition-colors"
                            >
                              Log out
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recent Account Activity Timeline */}
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="text-base font-semibold text-[var(--echo-text)]">Recent Account Activity</h3>
                      <p className="text-xs text-[var(--echo-text-muted)]">
                        Audit log of sensitive changes and verification requests.
                      </p>
                    </div>
                    {data.recentActivity.length === 0 ? (
                      <p className="text-xs text-[var(--echo-text-muted)] py-4">No recent security events recorded.</p>
                    ) : (
                      <div className="space-y-3">
                        {data.recentActivity.map((ev) => (
                          <div key={ev.id} className="flex items-start gap-3 text-xs">
                            <div className="w-2 h-2 rounded-full bg-[var(--echo-primary)] mt-1.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-[var(--echo-text)]">{ev.summary}</div>
                              <div className="text-[var(--echo-text-muted)]">
                                {new Date(ev.createdAt).toLocaleString()} · IP {ev.ipAddress}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* PRIVACY & DROPS */}
              {tab === 'privacy' && (
                <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--echo-text)]">Privacy &amp; Safety</h2>
                    <p className="text-xs text-[var(--echo-text-muted)]">
                      Control who can reach you, view your Drops, and follow your profile.
                    </p>
                  </div>

                  <div className="divide-y divide-[var(--echo-border)]">
                    <ToggleRow
                      checked={data.settings.isPrivateAccount}
                      onChange={(val) => updatePreference({ isPrivateAccount: val })}
                      label="Private account"
                      description="Only approved followers can see your posts and Drops."
                    />
                    <ToggleRow
                      checked={data.settings.loginAlertsEnabled}
                      onChange={(val) => updatePreference({ loginAlertsEnabled: val })}
                      label="New-device login alerts"
                      description="Email me immediately when my account signs in from a new browser or IP."
                    />
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="text-sm font-medium text-[var(--echo-text)]">Who can send you Direct Messages</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['EVERYONE', 'CONNECTIONS_ONLY', 'NOBODY'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => updatePreference({ allowDirectMessages: opt })}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all min-h-[44px] ${
                            data.settings.allowDirectMessages === opt
                              ? 'border-[var(--echo-primary)] bg-[var(--echo-primary)]/10 text-[var(--echo-primary)]'
                              : 'border-[var(--echo-border)] bg-[var(--echo-bg)] text-[var(--echo-text-muted)]'
                          }`}
                        >
                          {opt === 'EVERYONE'
                            ? 'Everyone'
                            : opt === 'CONNECTIONS_ONLY'
                            ? 'Connections'
                            : 'Nobody'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="text-sm font-medium text-[var(--echo-text)]">Default WOBELI Drops Audience</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['EVERYONE', 'FOLLOWERS', 'CLOSE_FRIENDS'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => updatePreference({ dropsVisibility: opt })}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all min-h-[44px] ${
                            data.settings.dropsVisibility === opt
                              ? 'border-[var(--echo-primary)] bg-[var(--echo-primary)]/10 text-[var(--echo-primary)]'
                              : 'border-[var(--echo-border)] bg-[var(--echo-bg)] text-[var(--echo-text-muted)]'
                          }`}
                        >
                          {opt === 'EVERYONE'
                            ? 'Everyone'
                            : opt === 'FOLLOWERS'
                            ? 'Followers'
                            : 'Close Friends'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* NOTIFICATIONS */}
              {tab === 'notifications' && (
                <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--echo-text)]">Notification Preferences</h2>
                      <p className="text-xs text-[var(--echo-text-muted)]">
                        Choose which ECHO activity triggers alerts and emails.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => playNotificationChime()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--echo-border)] text-xs font-medium hover:border-[var(--echo-primary)]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Test chime
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--echo-border)]">
                    <ToggleRow
                      checked={data.settings.emailNotifications}
                      onChange={(val) => updatePreference({ emailNotifications: val })}
                      label="Email digests &amp; activity"
                      description="Receive important activity summaries by email."
                    />
                    <ToggleRow
                      checked={data.settings.notifyComments}
                      onChange={(val) => updatePreference({ notifyComments: val })}
                      label="Comments on your posts"
                    />
                    <ToggleRow
                      checked={data.settings.notifyReplies}
                      onChange={(val) => updatePreference({ notifyReplies: val })}
                      label="Replies to your comments"
                    />
                    <ToggleRow
                      checked={data.settings.notifyReactions}
                      onChange={(val) => updatePreference({ notifyReactions: val })}
                      label="Likes &amp; reactions"
                    />
                    <ToggleRow
                      checked={data.settings.notifyConnections}
                      onChange={(val) => updatePreference({ notifyConnections: val })}
                      label="New followers &amp; connections"
                    />
                    <ToggleRow
                      checked={data.settings.notifyMessages}
                      onChange={(val) => updatePreference({ notifyMessages: val })}
                      label="Direct messages"
                    />
                  </div>
                </div>
              )}

              {/* APPEARANCE */}
              {tab === 'appearance' && (
                <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--echo-text)]">Theme &amp; Appearance</h2>
                    <p className="text-xs text-[var(--echo-text-muted)]">
                      Switch between Light, Dark, or follow your operating system automatically.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    {(
                      [
                        { id: 'light', label: 'Light', icon: Sun, desc: 'Warm paper & crisp contrast' },
                        { id: 'dark', label: 'Dark', icon: Moon, desc: 'Deep slate for low-light focus' },
                        { id: 'system', label: 'System', icon: Monitor, desc: 'Match OS appearance automatically' },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = preference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setThemePreference(opt.id);
                            void updatePreference({ themePreference: opt.id });
                          }}
                          className={`p-4 rounded-2xl border text-left transition-all space-y-2 ${
                            active
                              ? 'border-[var(--echo-primary)] bg-[var(--echo-primary)]/10 shadow-sm'
                              : 'border-[var(--echo-border)] bg-[var(--echo-bg)] hover:border-[var(--echo-primary)]/50'
                          }`}
                        >
                          <Icon
                            className={`w-5 h-5 ${
                              active ? 'text-[var(--echo-primary)]' : 'text-[var(--echo-text-muted)]'
                            }`}
                          />
                          <div className="text-sm font-semibold text-[var(--echo-text)]">{opt.label}</div>
                          <div className="text-xs text-[var(--echo-text-muted)]">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DATA & DANGER ZONE */}
              {tab === 'data' && (
                <>
                  <div className="rounded-2xl border border-[var(--echo-border)] bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--echo-text)]">Download Your Data</h2>
                      <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                        Export a JSON archive of your ECHO profile, posts, comments, settings, and security log.
                      </p>
                    </div>
                    <Button type="button" variant="secondary" onClick={handleDownloadData}>
                      <Download className="w-4 h-4 mr-2" />
                      Download JSON archive
                    </Button>
                  </div>

                  <div className="rounded-2xl border border-red-500/30 bg-[var(--echo-surface)] p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-semibold text-red-600">Deactivate or Delete Account</h3>
                        <p className="text-xs text-[var(--echo-text-muted)] mt-0.5">
                          Deactivating hides your profile until you sign back in. Permanent deletion includes a
                          14-day cooling-off period and requires your password plus a 6-digit email code.
                        </p>
                      </div>
                    </div>

                    <div className="max-w-md space-y-3">
                      <input
                        type="password"
                        value={dangerPassword}
                        onChange={(e) => setDangerPassword(e.target.value)}
                        placeholder="Confirm your current password"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-bg)] text-sm"
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleStartDangerOtp('DEACTIVATE')}
                        >
                          Deactivate account
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleStartDangerOtp('DELETE')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                          Delete permanently
                        </button>
                      </div>
                    </div>

                    {dangerOtp.sent && dangerMode && (
                      <div className="max-w-md p-4 rounded-2xl border border-red-500/30 bg-red-500/5 space-y-3">
                        <div className="text-xs font-semibold text-red-600">
                          {dangerMode === 'DELETE'
                            ? 'Confirm permanent deletion (14-day cooling-off)'
                            : 'Confirm account deactivation'}
                        </div>
                        <SixDigitCodeInput
                          maskedEmail={dangerOtp.maskedEmail}
                          expiresAt={dangerOtp.expiresAt}
                          loading={dangerOtp.loading}
                          error={dangerOtp.error}
                          onComplete={handleConfirmDanger}
                          onResend={() => handleStartDangerOtp(dangerMode)}
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
