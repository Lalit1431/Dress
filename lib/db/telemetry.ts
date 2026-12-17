export interface DbQuerySample {
  operation: string;
  scope: "platform" | "tenant" | "auth";
  tenantId: string | null;
  durationMs: number;
  rows: number | null;
  ok: boolean;
  recordedAt: string;
}

export interface DbTelemetrySummary {
  totalQueries: number;
  slowQueryCount: number;
  errorCount: number;
  avgDurationMs: number;
  p95DurationMs: number;
  maxDurationMs: number;
  slowThresholdMs: number;
  recentSlowQueries: DbQuerySample[];
}

const SLOW_QUERY_THRESHOLD_MS = 50;
const CRITICAL_QUERY_THRESHOLD_MS = 150;
const MAX_DURATION_SAMPLES = 250;
const MAX_SLOW_LOGS = 20;

const durationRing: number[] = [];
const slowQueryLogs: DbQuerySample[] = [];
let totalQueries = 0;
let slowQueryCount = 0;
let errorCount = 0;
let totalDurationMs = 0;
let maxDurationMs = 0;

function nowHighResMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

export function recordDbQueryMetric(sample: DbQuerySample): void {
  totalQueries += 1;
  totalDurationMs += sample.durationMs;
  if (sample.durationMs > maxDurationMs) {
    maxDurationMs = sample.durationMs;
  }
  if (!sample.ok) {
    errorCount += 1;
  }

  durationRing.push(sample.durationMs);
  if (durationRing.length > MAX_DURATION_SAMPLES) {
    durationRing.shift();
  }

  if (sample.durationMs >= SLOW_QUERY_THRESHOLD_MS) {
    slowQueryCount += 1;
    slowQueryLogs.unshift(sample);
    if (slowQueryLogs.length > MAX_SLOW_LOGS) {
      slowQueryLogs.pop();
    }

    if (sample.durationMs >= CRITICAL_QUERY_THRESHOLD_MS && process.env.NODE_ENV !== "test") {
      console.warn(
        `[db-telemetry] Slow query '${sample.operation}' took ${sample.durationMs.toFixed(1)}ms (scope=${sample.scope}${sample.tenantId ? `, tenant=${sample.tenantId}` : ""})`
      );
    }
  }
}

export async function measureDbQuery<T>(
  operation: string,
  meta: { scope: "platform" | "tenant" | "auth"; tenantId?: string | null },
  fn: () => Promise<T>
): Promise<T> {
  const start = nowHighResMs();
  let ok = true;
  try {
    const result = await fn();
    const durationMs = Math.max(0, nowHighResMs() - start);
    const rows = Array.isArray(result) ? result.length : result ? 1 : 0;
    recordDbQueryMetric({
      operation,
      scope: meta.scope,
      tenantId: meta.tenantId ?? null,
      durationMs,
      rows,
      ok,
      recordedAt: new Date().toISOString(),
    });
    return result;
  } catch (err) {
    ok = false;
    const durationMs = Math.max(0, nowHighResMs() - start);
    recordDbQueryMetric({
      operation,
      scope: meta.scope,
      tenantId: meta.tenantId ?? null,
      durationMs,
      rows: 0,
      ok,
      recordedAt: new Date().toISOString(),
    });
    throw err;
  }
}

export function getDbTelemetrySummary(): DbTelemetrySummary {
  const sorted = [...durationRing].sort((a, b) => a - b);
  const p95Idx = sorted.length > 0 ? Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95)) : 0;
  const avg = totalQueries > 0 ? totalDurationMs / totalQueries : 0;

  return {
    totalQueries,
    slowQueryCount,
    errorCount,
    avgDurationMs: Math.round(avg * 100) / 100,
    p95DurationMs: sorted.length > 0 ? Math.round(sorted[p95Idx] * 100) / 100 : 0,
    maxDurationMs: Math.round(maxDurationMs * 100) / 100,
    slowThresholdMs: SLOW_QUERY_THRESHOLD_MS,
    recentSlowQueries: [...slowQueryLogs],
  };
}

export function resetDbTelemetryForTests(): void {
  durationRing.length = 0;
  slowQueryLogs.length = 0;
  totalQueries = 0;
  slowQueryCount = 0;
  errorCount = 0;
  totalDurationMs = 0;
  maxDurationMs = 0;
}
