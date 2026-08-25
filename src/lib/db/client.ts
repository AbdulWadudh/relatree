import { type Client, createClient } from 'gel';
import { config } from '@/configs';

/**
 * The single Gel client for the process.
 *
 * Created lazily rather than at module load: importing this file must not open a socket, so
 * that a deployment with no database configured still boots, serves `/api/health`, and
 * reports the database as unconfigured instead of crashing on the first import.
 *
 * The client owns its own connection pool, so one instance is shared by every request. Never
 * construct a second one.
 */
let client: Client | null = null;

/** True when a DSN or instance name is configured. Nothing else here works without one. */
export function isConfigured(): boolean {
  return config.database.dsn !== undefined || config.database.instance !== undefined;
}

/**
 * The shared client, or null when no database is configured.
 *
 * Returns null rather than throwing: callers at a boundary decide what an absent database
 * means for them, and for readiness it means `unconfigured`, not a 500.
 */
export function getClient(): Client | null {
  if (!isConfigured()) return null;
  if (client !== null) return client;

  client = createClient({
    ...(config.database.dsn === undefined ? {} : { dsn: config.database.dsn }),
    ...(config.database.instance === undefined
      ? {}
      : { instanceName: config.database.instance }),
    ...(config.database.tlsCa === undefined ? {} : { tlsCA: config.database.tlsCa }),
    tlsSecurity: config.database.tlsSecurity,
    concurrency: config.database.concurrency,
    /*
     * The driver's default is to keep retrying an unreachable server for 30 seconds. That is
     * reasonable for a query and useless for a health probe: it made `/api/health/ready` hang
     * for 30s before reporting `down`, which is exactly the "diagnostic becomes an outage"
     * failure `health.ts` warns about. One second is enough to distinguish up from down.
     */
    waitUntilAvailable: 1_000,
  });
  return client;
}

export interface PingResult {
  readonly ok: boolean;
  /** Round-trip time of the probe query, in milliseconds. */
  readonly latencyMs: number;
  /** Present only when `ok` is false. Already safe to show a user. */
  readonly detail?: string;
}

/**
 * Round-trips the cheapest possible query.
 *
 * An error is a value here, not an exception: a health probe that throws turns a degraded
 * dependency into a broken endpoint, which is the opposite of what a readiness check is for.
 */
export async function ping(timeoutMs = 2_000): Promise<PingResult> {
  const started = performance.now();
  const active = getClient();
  if (active === null) {
    return { ok: false, latencyMs: 0, detail: 'No GEL_DSN or GEL_INSTANCE set.' };
  }
  try {
    // Belt and braces: `waitUntilAvailable` bounds connection retries, and this bounds a
    // query that connects but never answers. Neither alone caps the endpoint.
    await Promise.race([
      active.querySingle('select 1'),
      new Promise((_, reject) => {
        setTimeout(
          () => reject(new Error(`Database did not answer in ${timeoutMs}ms.`)),
          timeoutMs,
        );
      }),
    ]);
    return { ok: true, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      detail: error instanceof Error ? error.message : 'Unknown database error.',
    };
  }
}

/** Closes the pool. For tests and graceful shutdown only. */
export async function closeClient(): Promise<void> {
  if (client === null) return;
  const closing = client;
  client = null;
  await closing.close();
}
