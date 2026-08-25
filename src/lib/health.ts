export type HealthStatus = 'ok' | 'degraded' | 'unconfigured' | 'down';

export interface DependencyHealth {
  readonly status: HealthStatus;
  readonly latencyMs?: number;
  readonly detail?: string;
}

export interface ReadinessReport {
  readonly status: HealthStatus;
  readonly service: string;
  readonly version: string;
  readonly env: string;
  readonly uptimeSeconds: number;
  readonly checkedAt: string;
  readonly dependencies: Readonly<Record<string, DependencyHealth>>;
}

const startedAt = Date.now();

export function uptimeSeconds(): number {
  return Math.round((Date.now() - startedAt) / 1000);
}

/**
 * Runs a dependency probe with its own timeout and never throws. One slow dependency must not
 * make the readiness endpoint itself hang — that turns a diagnostic into an outage.
 */
export async function probe(
  check: (signal: AbortSignal) => Promise<DependencyHealth>,
  timeoutMs = 2_000,
): Promise<DependencyHealth> {
  const startedAtMs = Date.now();
  try {
    const result = await check(AbortSignal.timeout(timeoutMs));
    return { latencyMs: Date.now() - startedAtMs, ...result };
  } catch (error) {
    return {
      status: 'down',
      latencyMs: Date.now() - startedAtMs,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * `unconfigured` is deliberately not `down`. A dependency nobody wired up yet is a fact about
 * the deployment, not a fault, and should not page anyone.
 */
export function rollUp(dependencies: Readonly<Record<string, DependencyHealth>>): HealthStatus {
  const statuses = Object.values(dependencies).map((entry) => entry.status);
  if (statuses.includes('down')) return 'down';
  if (statuses.includes('degraded')) return 'degraded';
  if (statuses.length > 0 && statuses.every((status) => status === 'unconfigured')) {
    return 'unconfigured';
  }
  return 'ok';
}

export function httpStatusFor(status: HealthStatus): 200 | 503 {
  return status === 'down' ? 503 : 200;
}
