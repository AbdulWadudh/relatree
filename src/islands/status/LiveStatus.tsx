import { Refresh01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useCallback, useEffect, useState } from 'react';
import { StatusBadge, statusLabel } from '@/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import type { DependencyHealth, HealthStatus, ReadinessReport } from '@/lib/health';

const REFRESH_MS = 30_000;

interface LiveStatusProps {
  /** SSR-rendered report, so the page is complete before hydration. Plain JSON only. */
  readonly initial: ReadinessReport;
}

const DEPENDENCY_LABELS: Record<string, string> = {
  database: 'Database',
  observability: 'Telemetry',
};

export default function LiveStatus({ initial }: LiveStatusProps) {
  const [report, setReport] = useState<ReadinessReport>(initial);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    setPending(true);
    try {
      // A 503 body is still a valid report — that is exactly the state worth showing.
      const response = await fetch('/api/health/ready', {
        headers: { Accept: 'application/json' },
      });
      setReport((await response.json()) as ReadinessReport);
      setFailed(false);
    } catch {
      // Network failure says nothing about the service itself; surface it without discarding data.
      setFailed(true);
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const dependencies = Object.entries(report.dependencies);

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="font-heading font-semibold text-lg leading-tight">
              {overallHeadline(report.status)}
            </p>
            <p className="mt-1 text-muted-foreground text-xs">
              Checked {formatTime(report.checkedAt)} · up {formatUptime(report.uptimeSeconds)} ·
              v{report.version}
            </p>
          </div>
          <StatusBadge status={report.status} live={true} />
        </CardContent>
      </Card>

      <section aria-labelledby="dependencies-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="dependencies-heading" className="font-heading font-semibold text-base">
            Components
          </h2>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={pending}
            className="-me-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-3 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <HugeiconsIcon
              icon={Refresh01Icon}
              size={14}
              strokeWidth={2}
              aria-hidden={true}
              className={pending ? 'animate-spin motion-reduce:animate-none' : undefined}
            />
            {pending ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <ul className="space-y-3">
          {dependencies.map(([name, health]) => (
            <li key={name}>
              <DependencyRow name={DEPENDENCY_LABELS[name] ?? name} health={health} />
            </li>
          ))}
        </ul>
      </section>

      {/* Polite: a background refresh must not interrupt whatever the user is reading. */}
      <p aria-live="polite" className="text-muted-foreground text-xs">
        {failed
          ? 'Could not reach the status endpoint. Showing the last successful check.'
          : `Refreshes automatically every ${REFRESH_MS / 1000} seconds.`}
      </p>
    </div>
  );
}

function DependencyRow({
  name,
  health,
}: {
  readonly name: string;
  readonly health: DependencyHealth;
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="font-medium text-sm">{name}</p>
          <p className="mt-0.5 text-muted-foreground text-xs">
            {health.detail ?? statusLabel(health.status)}
            {health.latencyMs === undefined ? '' : ` · ${health.latencyMs} ms`}
          </p>
        </div>
        <StatusBadge status={health.status} />
      </CardContent>
    </Card>
  );
}

function overallHeadline(status: HealthStatus): string {
  switch (status) {
    case 'ok':
      return 'All systems operational';
    case 'degraded':
      return 'Partial degradation';
    case 'down':
      return 'Service disruption';
    case 'unconfigured':
      return 'Awaiting configuration';
  }
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3_600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3_600)}h`;
  return `${Math.floor(seconds / 86_400)}d`;
}

function formatTime(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? 'just now' : parsed.toLocaleTimeString();
}
