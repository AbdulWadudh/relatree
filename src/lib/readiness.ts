import { config } from '@/configs';
import { isConfigured, ping } from '@/lib/db/client';
import {
  type DependencyHealth,
  probe,
  type ReadinessReport,
  rollUp,
  uptimeSeconds,
} from '@/lib/health';

/**
 * Single source of the readiness report, shared by `/api/health/ready` and the status page,
 * so the JSON a monitor scrapes and the page a human reads can never disagree.
 */
export async function buildReadinessReport(): Promise<ReadinessReport> {
  const [database, observability] = await Promise.all([checkDatabase(), checkObservability()]);
  const dependencies = { database, observability };

  return {
    status: rollUp(dependencies),
    service: config.app.name.toLowerCase(),
    version: config.app.version,
    env: config.app.env,
    uptimeSeconds: uptimeSeconds(),
    checkedAt: new Date().toISOString(),
    dependencies,
  };
}

async function checkDatabase(): Promise<DependencyHealth> {
  if (!isConfigured()) {
    return { status: 'unconfigured', detail: 'No GEL_DSN or GEL_INSTANCE set.' };
  }
  const result = await ping();
  if (result.ok) return { status: 'ok', latencyMs: result.latencyMs };
  return {
    status: 'down',
    detail: result.detail ?? 'Database did not answer.',
    latencyMs: result.latencyMs,
  };
}

function checkObservability(): Promise<DependencyHealth> {
  if (!config.observability.enabled) {
    return Promise.resolve({ status: 'unconfigured', detail: 'Telemetry is disabled.' });
  }
  return probe(async (signal) => {
    const response = await fetch(new URL('/healthz', config.observability.endpoint), {
      signal,
    });
    return response.ok
      ? { status: 'ok' }
      : { status: 'degraded', detail: `Upstream returned HTTP ${response.status}.` };
  });
}
