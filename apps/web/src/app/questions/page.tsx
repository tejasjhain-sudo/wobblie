'use client';

import React, { useEffect, useState } from 'react';
import { HelpCircle, Send } from 'lucide-react';
import { Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function DailyQuestionsPage() {
  const [question, setQuestion] = useState<any>(null);
  const [answers, setAnswers] = useState<any[]>([]);
  const [archive, setArchive] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ question: any; answers: any[] }>('/api/questions/today'),
      apiFetch<{ questions: any[] }>('/api/questions/archive'),
    ])
      .then(([todayRes, archiveRes]) => {
        setQuestion(todayRes.question);
        setAnswers(todayRes.answers || []);
        setArchive(archiveRes.questions || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!question || !body.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ answer: any }>(`/api/questions/${question.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim(), isAnonymous }),
      });
      setAnswers((prev) => [res.answer, ...prev]);
      setBody('');
    } catch (err: any) {
      alert(err.message || 'Please sign in to answer.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[var(--echo-accent)]" />
          <h1 className="text-xl font-bold text-[var(--echo-text)]">Daily Question</h1>
        </div>

        {loading ? (
          <Card className="p-6 text-sm text-[var(--echo-muted)]">Loading today&apos;s question...</Card>
        ) : !question ? (
          <Card className="p-6 text-sm text-[var(--echo-muted)]">
            No daily question has been published yet. Check back soon.
          </Card>
        ) : (
          <>
            <Card className="p-6 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--echo-accent)]">
                Featured Today
              </div>
              <h2 className="text-lg font-semibold text-[var(--echo-text)]">{question.prompt}</h2>
              <form onSubmit={handleAnswer} className="space-y-3 pt-2 border-t border-[var(--echo-border)]">
                <textarea
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Share your perspective..."
                  className="w-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] rounded-xl p-3 text-sm text-[var(--echo-text)] focus:outline-none focus:border-[var(--echo-accent)]"
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-[var(--echo-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                    />
                    <span>Answer anonymously</span>
                  </label>
                  <Button type="submit" size="sm" disabled={!body.trim() || submitting}>
                    <Send className="w-3.5 h-3.5 mr-1.5" />
                    Submit Answer
                  </Button>
                </div>
              </form>
            </Card>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--echo-text)]">
                Answers ({answers.length})
              </h3>
              {answers.length === 0 ? (
                <Card className="p-5 text-sm text-[var(--echo-muted)]">
                  Be the first to answer today&apos;s question.
                </Card>
              ) : (
                answers.map((a) => (
                  <Card key={a.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                      <span className="font-semibold text-[var(--echo-text)]">
                        {a.isAnonymous ? 'Anonymous' : `@${a.authorUsername}`}
                      </span>
                      <span>{new Date(a.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-sm text-[var(--echo-text)] whitespace-pre-wrap">{a.body}</p>
                  </Card>
                ))
              )}
            </div>
          </>
        )}

        {archive.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-[var(--echo-border)]">
            <h3 className="text-sm font-semibold text-[var(--echo-text)]">Previous Questions</h3>
            <div className="space-y-2">
              {archive.map((q) => (
                <Card key={q.id} className="p-3 flex items-center justify-between text-sm">
                  <span className="text-[var(--echo-text)] truncate">{q.prompt}</span>
                  <span className="text-xs text-[var(--echo-muted)] shrink-0 ml-3">
                    {q.answerCount} answers
                  </span>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
