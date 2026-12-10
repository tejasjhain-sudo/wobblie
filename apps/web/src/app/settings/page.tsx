'use client';

import React, { useEffect, useState } from 'react';
import {
  User,
  Shield,
  Bell,
  MessageSquare,
  Sliders,
  Eye,
  Lock,
  Database,
  HelpCircle,
} from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const SECTIONS = [
  { id: 'Account', label: 'Account', icon: User },
  { id: 'Privacy', label: 'Privacy & Safety', icon: Shield },
  { id: 'Notifications', label: 'Notifications', icon: Bell },
  { id: 'Messages', label: 'Messages', icon: MessageSquare },
  { id: 'Feed', label: 'Feed & Content', icon: Sliders },
  { id: 'Appearance', label: 'Appearance & Accessibility', icon: Eye },
  { id: 'Security', label: 'Security', icon: Lock },
  { id: 'Data', label: 'Your Data', icon: Database },
  { id: 'Help', label: 'Help & About', icon: HelpCircle },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

export default function SettingsPage() {
  const [section, setSection] = useState<SectionId>('Account');
  const [username, setUsername] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [allowDirectMessages, setAllowDirectMessages] = useState('CONNECTIONS_ONLY');
  const [activityVisibility, setActivityVisibility] = useState('EVERYONE');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [notifyComments, setNotifyComments] = useState(true);
  const [notifyReplies, setNotifyReplies] = useState(true);
  const [notifyReactions, setNotifyReactions] = useState(true);
  const [notifyConnections, setNotifyConnections] = useState(true);
  const [notifyMessages, setNotifyMessages] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ username?: string; emailVerified?: boolean; settings?: any }>('/api/auth/me')
      .then((d) => {
        if (d.username) setUsername(d.username);
        if (d.emailVerified !== undefined) setEmailVerified(d.emailVerified);
        if (d.settings) {
          setAllowDirectMessages(d.settings.allowDirectMessages || 'CONNECTIONS_ONLY');
          setEmailNotifications(Boolean(d.settings.emailNotifications));
          setNotifyComments(Boolean(d.settings.notifyComments));
          setNotifyReplies(Boolean(d.settings.notifyReplies));
          setNotifyReactions(Boolean(d.settings.notifyReactions));
          setNotifyConnections(Boolean(d.settings.notifyConnections));
          setNotifyMessages(Boolean(d.settings.notifyMessages));
        }
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/users/me/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          allowDirectMessages,
          emailNotifications,
          notifyComments,
          notifyReplies,
          notifyReactions,
          notifyConnections,
          notifyMessages,
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch (err: any) {
      setError(err.message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    const confirmText = window.prompt(
      'Type DELETE to permanently delete your ECHO account and sign out of all sessions:'
    );
    if (confirmText !== 'DELETE') return;
    await apiFetch('/api/auth/account', { method: 'DELETE' });
    window.location.href = '/auth/login';
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-[#191A18]">Settings</h1>
          <p className="text-xs text-[#777A76]">
            Manage your account, privacy, notifications, and security preferences.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <Card className="p-2 h-fit space-y-0.5 sm:col-span-1 min-w-0">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSection(s.id)}
                  className={`w-full text-left px-3 py-2 rounded-[8px] text-xs font-medium flex items-center gap-2.5 transition-colors ${
                    active
                      ? 'bg-[#3457D5]/10 text-[#3457D5] font-semibold'
                      : 'text-[#777A76] hover:text-[#191A18] hover:bg-[#F7F7F4]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </Card>

          <Card className="p-6 sm:col-span-2 space-y-5 min-w-0 overflow-hidden">
            {error && (
              <div className="p-3 rounded-[10px] bg-[#DC2626]/10 text-[#DC2626] text-xs">{error}</div>
            )}

            {section === 'Account' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Account</h2>
                  <p className="text-xs text-[#777A76]">Your ECHO account details.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#777A76] mb-1">Username</label>
                  <input
                    type="text"
                    readOnly
                    value={username ? `@${username}` : 'Not signed in'}
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#F7F7F4] text-sm"
                  />
                </div>
                <div className="flex items-center justify-between p-3 rounded-[10px] bg-[#F7F7F4] border border-[#E5E5E1]">
                  <div>
                    <p className="text-xs font-medium text-[#191A18]">Email verification</p>
                    <p className="text-[11px] text-[#777A76]">
                      {emailVerified ? 'Verified' : 'Pending verification'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {(section === 'Privacy' || section === 'Messages') && (
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold">
                    {section === 'Privacy' ? 'Privacy & Safety' : 'Messages'}
                  </h2>
                  <p className="text-xs text-[#777A76]">
                    Control who can reach you. Anonymous posting hides your identity from other
                    members while preserving platform moderation.
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Who can message you</label>
                  <select
                    value={allowDirectMessages}
                    onChange={(e) => setAllowDirectMessages(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm"
                  >
                    <option value="CONNECTIONS_ONLY">Accepted connections only</option>
                    <option value="EVERYONE">Everyone</option>
                    <option value="NOBODY">Nobody</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Activity status (Online &amp; Last active)</label>
                  <select
                    value={activityVisibility}
                    onChange={async (e) => {
                      const val = e.target.value;
                      setActivityVisibility(val);
                      await apiFetch('/api/users/me/activity-visibility', {
                        method: 'PATCH',
                        body: JSON.stringify({ visibility: val }),
                      }).catch(() => {});
                    }}
                    className="w-full px-3.5 py-2 rounded-[10px] border border-[#E5E5E1] bg-[#FFFFFF] text-sm"
                  >
                    <option value="EVERYONE">Everyone</option>
                    <option value="CONNECTIONS">Connections only</option>
                    <option value="NOBODY">Nobody</option>
                  </select>
                </div>
                <div className="flex items-center gap-3">
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save preferences'}
                  </Button>
                  {saved && <span className="text-xs text-[#3457D5]">Saved</span>}
                </div>
              </form>
            )}

            {section === 'Notifications' && (
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Notifications</h2>
                  <p className="text-xs text-[#777A76]">Choose which updates you receive.</p>
                </div>
                <div className="space-y-2.5 text-sm">
                  {[
                    { label: 'Comments on your posts', val: notifyComments, set: setNotifyComments },
                    { label: 'Replies to your comments', val: notifyReplies, set: setNotifyReplies },
                    { label: 'Reactions', val: notifyReactions, set: setNotifyReactions },
                    { label: 'Connection requests', val: notifyConnections, set: setNotifyConnections },
                    { label: 'Direct messages', val: notifyMessages, set: setNotifyMessages },
                    { label: 'Email notifications', val: emailNotifications, set: setEmailNotifications },
                  ].map((item) => (
                    <label key={item.label} className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.val}
                        onChange={(e) => item.set(e.target.checked)}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save preferences'}
                  </Button>
                  {saved && <span className="text-xs text-[#3457D5]">Saved</span>}
                </div>
              </form>
            )}

            {(section === 'Feed' || section === 'Appearance' || section === 'Security') && (
              <div className="space-y-2">
                <h2 className="text-base font-semibold">
                  {SECTIONS.find((s) => s.id === section)?.label}
                </h2>
                <p className="text-xs text-[#777A76] leading-relaxed">
                  ECHO uses HTTP-only session cookies and deterministic EchoMatch topic matching.
                  Light editorial theme is active.
                </p>
              </div>
            )}

            {section === 'Data' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#DC2626]">Your Data & Account Deletion</h2>
                  <p className="text-xs text-[#777A76] mt-1">
                    Deleting your account permanently removes your profile and revokes all active
                    sessions.
                  </p>
                </div>
                <Button variant="danger" size="sm" onClick={handleDeleteAccount}>
                  Delete Account
                </Button>
              </div>
            )}

            {section === 'Help' && (
              <div className="space-y-2">
                <h2 className="text-base font-semibold">Help & About ECHO</h2>
                <p className="text-xs text-[#777A76] leading-relaxed">
                  ECHO — Be heard. Find your people. Built for honest conversations, communities,
                  and privacy-respecting connections.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
