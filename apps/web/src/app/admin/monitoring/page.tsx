'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Server,
} from 'lucide-react';
import { Badge, Button, Card } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

type RangeKey = '1h' | '6h' | '24h' | '7d';

export default function AdminMonitoringPage() {
  const [range, setRange] = useState<RangeKey>('1h');
  const [overview, setOverview] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [ov, hl, mt] = await Promise.all([
        apiFetch<any>('/api/admin/monitoring/overview'),
        apiFetch<any>('/api/admin/monitoring/health'),
        apiFetch<any>(`/api/admin/monitoring/metrics?range=${range}`),
      ]);
      setOverview(ov);
      setHealth(hl);
      setMetrics(mt);
    } catch (err: any) {
      setError(err?.message || 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 30_000);
    return () => clearInterval(timer);
  }, [loadAll]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="p-2 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface)] text-[var(--echo-muted)] hover:text-[var(--echo-text)]"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[var(--echo-text)]">
                Infrastructure Monitoring
              </h1>
              <p className="text-xs text-[var(--echo-muted)]">
                Amazon CloudWatch &amp; EC2 health · Auto-refreshes every 30s
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(['1h', '6h', '24h', '7d'] as RangeKey[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  range === r
                    ? 'bg-[var(--echo-accent)] text-white border-[var(--echo-accent)]'
                    : 'bg-[var(--echo-surface)] text-[var(--echo-text)] border-[var(--echo-border)] hover:bg-[var(--echo-elevated)]'
                }`}
              >
                {r}
              </button>
            ))}
            <Button variant="secondary" size="sm" onClick={loadAll} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {error && (
          <Card className="p-4 border-red-200 bg-red-50 text-xs text-red-700">{error}</Card>
        )}

        {health?.warnings?.length > 0 && (
          <Card className="p-4 border-amber-200 bg-amber-50 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <AlertTriangle className="w-4 h-4" />
              <span>Health Warnings</span>
            </div>
            {health.warnings.map((w: string, i: number) => (
              <p key={i} className="text-xs text-amber-700 pl-6">
                {w}
              </p>
            ))}
          </Card>
        )}

        {loading && !overview ? (
          <Card className="p-8 text-center text-sm text-[var(--echo-muted)]">
            Loading infrastructure metrics...
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                  <span>EC2 Instance</span>
                  <Server className="w-4 h-4 text-[var(--echo-accent)]" />
                </div>
                <p className="text-sm font-bold text-[var(--echo-text)] truncate">
                  {overview?.instanceId || 'i-0831d2ca0519d9842'}
                </p>
                <p className="text-[11px] text-[var(--echo-muted)]">
                  {overview?.region} · Uptime {Math.floor((overview?.uptimeSeconds || 0) / 3600)}h
                </p>
              </Card>

              <Card className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                  <span>Memory Usage</span>
                  <Cpu className="w-4 h-4 text-[var(--echo-accent)]" />
                </div>
                <p className="text-lg font-bold text-[var(--echo-text)]">
                  {overview?.memory?.usedPercent ?? 0}%
                </p>
                <p className="text-[11px] text-[var(--echo-muted)]">
                  Load: {overview?.loadAverage?.m1} / {overview?.loadAverage?.m5} /{' '}
                  {overview?.loadAverage?.m15}
                </p>
              </Card>

              <Card className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                  <span>PostgreSQL</span>
                  <Database className="w-4 h-4 text-[var(--echo-accent)]" />
                </div>
                <div className="flex items-center gap-1.5">
                  {health?.postgres?.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                  )}
                  <span className="text-sm font-bold text-[var(--echo-text)]">
                    {health?.postgres?.ok ? 'Healthy' : 'Unhealthy'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--echo-muted)]">
                  Latency: {health?.postgres?.latencyMs ?? 0} ms
                </p>
              </Card>

              <Card className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--echo-muted)]">
                  <span>API Service</span>
                  <Activity className="w-4 h-4 text-[var(--echo-accent)]" />
                </div>
                <Badge variant="accent">Online</Badge>
                <p className="text-[11px] text-[var(--echo-muted)]">
                  Uptime: {Math.floor((health?.api?.uptimeSeconds || 0) / 60)}m
                </p>
              </Card>
            </div>

            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--echo-text)] flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[var(--echo-accent)]" />
                  CloudWatch Metrics ({range})
                </h2>
                {metrics?.cloudwatchError && (
                  <span className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                    {metrics.cloudwatchError}
                  </span>
                )}
              </div>

              {metrics?.series?.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {metrics.series.map((s: any) => {
                    const latest = s.values?.[0];
                    const max = Math.max(...(s.values?.length ? s.values : [1]), 1);
                    return (
                      <div
                        key={s.id}
                        className="p-4 rounded-xl border border-[var(--echo-border)] bg-[var(--echo-surface-elevated)] space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[var(--echo-text)]">{s.label || s.id}</span>
                          <span className="font-bold text-[var(--echo-accent)]">
                            {latest !== undefined ? Number(latest).toFixed(2) : '—'}
                          </span>
                        </div>
                        <div className="flex items-end gap-1 h-16">
                          {(s.values || [])
                            .slice(0, 24)
                            .reverse()
                            .map((v: number, idx: number) => (
                              <div
                                key={idx}
                                className="flex-1 bg-[var(--echo-accent)]/80 rounded-t"
                                style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
                              />
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--echo-muted)]">
                  No CloudWatch datapoints available yet for this range.
                </p>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
