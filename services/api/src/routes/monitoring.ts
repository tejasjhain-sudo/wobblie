import { Router } from 'express';
import os from 'node:os';
import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { prisma } from '@echo/database';

export const monitoringRouter = Router();

const region = process.env.AWS_REGION || 'ap-south-1';
const instanceId = process.env.EC2_INSTANCE_ID || 'i-0831d2ca0519d9842';
const cw = new CloudWatchClient({ region });

const cache = new Map<string, { expiresAt: number; data: unknown }>();
function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.data as T;
  return null;
}
function setCached(key: string, data: unknown, ttlMs: number) {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

monitoringRouter.get('/overview', async (_req, res) => {
  const cached = getCached<any>('overview');
  if (cached) {
    res.json(cached);
    return;
  }

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const memPercent = Math.round((usedMem / totalMem) * 1000) / 10;
  const load = os.loadavg();

  const data = {
    instanceId,
    region,
    uptimeSeconds: Math.floor(os.uptime()),
    processUptimeSeconds: Math.floor(process.uptime()),
    cpuCount: os.cpus().length,
    loadAverage: { m1: Number(load[0].toFixed(2)), m5: Number(load[1].toFixed(2)), m15: Number(load[2].toFixed(2)) },
    memory: {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      usedPercent: memPercent,
    },
    cachedAt: new Date().toISOString(),
  };
  setCached('overview', data, 30_000);
  res.json(data);
});

monitoringRouter.get('/metrics', async (req, res) => {
  const range = String(req.query.range || '1h');
  const cacheKey = `metrics:${range}`;
  const cached = getCached<any>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const now = new Date();
  const hours = range === '7d' ? 168 : range === '24h' ? 24 : range === '6h' ? 6 : 1;
  const period = range === '7d' ? 3600 : range === '24h' ? 900 : 60;
  const startTime = new Date(now.getTime() - hours * 3600 * 1000);

  try {
    const cmd = new GetMetricDataCommand({
      StartTime: startTime,
      EndTime: now,
      MetricDataQueries: [
        {
          Id: 'cpu',
          MetricStat: {
            Metric: { Namespace: 'AWS/EC2', MetricName: 'CPUUtilization', Dimensions: [{ Name: 'InstanceId', Value: instanceId }] },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'mem',
          MetricStat: {
            Metric: { Namespace: 'CWAgent', MetricName: 'mem_used_percent', Dimensions: [{ Name: 'InstanceId', Value: instanceId }] },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'disk',
          MetricStat: {
            Metric: { Namespace: 'CWAgent', MetricName: 'disk_used_percent', Dimensions: [{ Name: 'InstanceId', Value: instanceId }, { Name: 'path', Value: '/' }] },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'netIn',
          MetricStat: {
            Metric: { Namespace: 'AWS/EC2', MetricName: 'NetworkIn', Dimensions: [{ Name: 'InstanceId', Value: instanceId }] },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'netOut',
          MetricStat: {
            Metric: { Namespace: 'AWS/EC2', MetricName: 'NetworkOut', Dimensions: [{ Name: 'InstanceId', Value: instanceId }] },
            Period: period,
            Stat: 'Sum',
          },
        },
      ],
    });

    const out = await cw.send(cmd);
    const series = (out.MetricDataResults || []).map((r) => ({
      id: r.Id,
      label: r.Label,
      timestamps: (r.Timestamps || []).map((t) => t.toISOString()),
      values: r.Values || [],
    }));
    const payload = { range, period, series, cloudwatchError: null, cachedAt: new Date().toISOString() };
    setCached(cacheKey, payload, 60_000);
    res.json(payload);
  } catch (err: any) {
    res.json({
      range,
      period,
      series: [],
      cloudwatchError: err?.message || 'CloudWatch IAM permissions pending',
      cachedAt: new Date().toISOString(),
    });
  }
});

monitoringRouter.get('/health', async (_req, res) => {
  const cached = getCached<any>('health');
  if (cached) {
    res.json(cached);
    return;
  }

  const dbStart = Date.now();
  let dbOk = false;
  let dbLatencyMs = 0;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
    dbLatencyMs = Date.now() - dbStart;
  } catch {
    dbLatencyMs = Date.now() - dbStart;
  }

  const totalMem = os.totalmem();
  const usedPercent = Math.round(((totalMem - os.freemem()) / totalMem) * 1000) / 10;
  const warnings: string[] = [];
  if (!dbOk) warnings.push('PostgreSQL health check failed');
  if (usedPercent > 85) warnings.push(`High memory usage (${usedPercent}%)`);

  const data = {
    status: warnings.length === 0 ? 'healthy' : 'warning',
    warnings,
    postgres: { ok: dbOk, latencyMs: dbLatencyMs },
    api: { ok: true, uptimeSeconds: Math.floor(process.uptime()) },
    checkedAt: new Date().toISOString(),
  };
  setCached('health', data, 30_000);
  res.json(data);
});
