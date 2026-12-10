'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card } from '@echo/ui';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

export default function AdminRankingPage() {
  const [weights, setWeights] = useState<Record<string, number> | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ config: any }>('/api/admin/ranking')
      .then((d) => setWeights(d.config?.forYou?.weights || null))
      .catch((e) => setError(e.message || 'Admin access required'));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!weights) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ config: any }>('/api/admin/ranking', {
        method: 'PATCH',
        body: JSON.stringify({ forYou: { weights } }),
      });
      setWeights(res.config.forYou.weights);
      setMessage('Ranking configuration updated and logged to audit trail.');
    } catch (err: any) {
      setError(err.message || 'Failed to update ranking config');
    } finally {
      setSaving(false);
    }
  }

  const sum = weights
    ? Object.values(weights).reduce((acc, v) => acc + Number(v || 0), 0)
    : 0;

  return (
    <AdminShell>
      <div className="space-y-6 max-w-2xl">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--echo-text)]">Feed Ranking Control</h1>
          <p className="text-sm text-[var(--echo-muted)]">
            Configure deterministic weights for the For You feed. Weights must sum to 1.00.
          </p>
        </div>

        {error && <Card className="p-4 text-sm text-[var(--echo-danger)]">{error}</Card>}
        {message && <Card className="p-4 text-sm text-emerald-700 bg-emerald-50">{message}</Card>}

        {weights && (
          <Card className="p-5">
            <form onSubmit={handleSave} className="space-y-4">
              {Object.entries(weights).map(([key, val]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <label className="text-sm font-medium text-[var(--echo-text)]">{key}</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={val}
                    onChange={(e) =>
                      setWeights((prev) => ({
                        ...(prev || {}),
                        [key]: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-24 rounded-lg border border-[var(--echo-border)] px-2.5 py-1.5 text-sm text-right"
                  />
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 border-t border-[var(--echo-border)] text-sm">
                <span className="text-[var(--echo-muted)]">Total Weight</span>
                <span className={`font-semibold ${Math.abs(sum - 1) > 0.02 ? 'text-[var(--echo-danger)]' : 'text-emerald-600'}`}>
                  {sum.toFixed(2)}
                </span>
              </div>
              <Button type="submit" disabled={saving || Math.abs(sum - 1) > 0.02}>
                {saving ? 'Saving...' : 'Save Configuration'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </AdminShell>
  );
}
