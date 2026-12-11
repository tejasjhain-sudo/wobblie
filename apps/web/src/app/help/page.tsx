'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  HelpCircle,
  LifeBuoy,
  Lock,
  MessageSquare,
  Search,
  Send,
  Shield,
  User,
} from 'lucide-react';
import { Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

const HELP_CATEGORIES = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    icon: BookOpen,
    articles: [
      { q: 'How do I create an account?', a: 'Sign up with your email and choose a unique username. Verify your email to unlock all features.' },
      { q: 'How do I install ECHO on my phone?', a: 'Open echo.flixstudios.in in Chrome or Safari and tap Install App / Add to Home Screen.' },
    ],
  },
  {
    id: 'account',
    title: 'Account & Profile',
    icon: User,
    articles: [
      { q: 'How do I edit my profile photo and bio?', a: 'Go to Profile, click Edit Profile, upload a new photo, update your bio, and click Save.' },
      { q: 'How do I reset my password?', a: 'Use Forgot Password on the login page or update it from Settings → Security.' },
    ],
  },
  {
    id: 'messages-rooms',
    title: 'Messages & Rooms',
    icon: MessageSquare,
    articles: [
      { q: 'How do WOBELI Rooms channels work?', a: 'Each room has isolated channels (#general, #announcements, #media, #questions) with role-based permissions.' },
      { q: 'How do Direct Messages work?', a: 'Connect with a user or send a message request if their privacy settings allow it.' },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Security',
    icon: Shield,
    articles: [
      { q: 'How do I block or report a user?', a: 'Open their profile or click their username in a Room to block, mute, or report.' },
      { q: 'Who can see my activity?', a: 'Manage profile, online status, and message request visibility in Settings → Privacy.' },
    ],
  },
];

export default function HelpCenterPage() {
  const [q, setQ] = useState('');
  const [tickets, setTickets] = useState<any[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Account & Profile');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ tickets: any[] }>('/api/support/tickets')
      .then((res) => setTickets(res.tickets || []))
      .catch(() => {});
  }, []);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ ticket: any }>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), category, message: message.trim() }),
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSubject('');
      setMessage('');
      setStatusMsg('Support ticket submitted. Our team will respond shortly.');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Please sign in to submit a support ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = HELP_CATEGORIES.map((cat) => ({
    ...cat,
    articles: cat.articles.filter(
      (a) =>
        !q.trim() ||
        a.q.toLowerCase().includes(q.toLowerCase()) ||
        a.a.toLowerCase().includes(q.toLowerCase()) ||
        cat.title.toLowerCase().includes(q.toLowerCase())
    ),
  })).filter((c) => c.articles.length > 0);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <LifeBuoy className="w-6 h-6 text-[var(--echo-accent)]" />
            <div>
              <h1 className="text-xl font-bold text-[var(--echo-text)]">ECHO Help Center</h1>
              <p className="text-xs text-[var(--echo-muted)]">Search help articles or submit a support ticket.</p>
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--echo-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search help articles, privacy, rooms, account recovery..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-sm outline-none focus:border-[var(--echo-accent)]"
            />
          </div>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((cat) => {
            const Icon = cat.icon;
            return (
              <Card key={cat.id} className="p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--echo-text)]">
                  <Icon className="w-4 h-4 text-[var(--echo-accent)]" />
                  <span>{cat.title}</span>
                </div>
                <div className="space-y-3">
                  {cat.articles.map((art, i) => (
                    <div key={i} className="space-y-1">
                      <p className="text-xs font-semibold text-[var(--echo-text)]">{art.q}</p>
                      <p className="text-xs text-[var(--echo-muted)] leading-relaxed">{art.a}</p>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[var(--echo-accent)]" />
            <h2 className="text-base font-bold text-[var(--echo-text)]">Contact Support</h2>
          </div>
          {statusMsg && (
            <div className="p-3 rounded-xl bg-[var(--echo-accent-soft)] border border-[var(--echo-accent)]/20 text-xs text-[var(--echo-text)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--echo-accent)] shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          <form onSubmit={submitTicket} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g. Cannot verify email)"
                className="h-9 px-3 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-xs outline-none focus:border-[var(--echo-accent)]"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-xs outline-none focus:border-[var(--echo-accent)]"
              >
                <option>Account &amp; Profile</option>
                <option>Messages &amp; Rooms</option>
                <option>Privacy &amp; Security</option>
                <option>Bug Report</option>
              </select>
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your issue..."
              rows={3}
              className="w-full p-3 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-xs outline-none focus:border-[var(--echo-accent)]"
            />
            <Button type="submit" variant="primary" size="sm" disabled={submitting} className="gap-1.5">
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </form>

          {tickets.length > 0 && (
            <div className="pt-4 border-t border-[var(--echo-border)] space-y-2">
              <p className="text-xs font-semibold text-[var(--echo-text)]">Your Support Tickets</p>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--echo-text)] truncate">{t.subject}</p>
                    <p className="text-[11px] text-[var(--echo-muted)]">{t.category}</p>
                  </div>
                  <Badge variant="accent">{t.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
