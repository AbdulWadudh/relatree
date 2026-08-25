import type { HealthStatus } from '@/lib/health';
import { cn } from '@/lib/utils';

/**
 * Status is never conveyed by colour alone — each state carries its own label and a distinct
 * dot treatment, so it survives greyscale and colour-vision differences.
 */
const PRESENTATION: Record<
  HealthStatus,
  { readonly label: string; readonly dot: string; readonly chip: string }
> = {
  ok: {
    label: 'Operational',
    dot: 'bg-emerald-500',
    chip: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  degraded: {
    label: 'Degraded',
    dot: 'bg-amber-500',
    chip: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  down: {
    label: 'Outage',
    dot: 'bg-destructive',
    chip: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
  unconfigured: {
    label: 'Not configured',
    dot: 'bg-muted-foreground/60',
    chip: 'border-border bg-muted text-muted-foreground',
  },
};

export function statusLabel(status: HealthStatus): string {
  return PRESENTATION[status].label;
}

interface StatusBadgeProps {
  readonly status: HealthStatus;
  readonly className?: string;
  /** Pulse the dot on healthy states. Suppressed under reduced-motion by the utility itself. */
  readonly live?: boolean;
}

export function StatusBadge({ status, className, live = false }: StatusBadgeProps) {
  const presentation = PRESENTATION[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1 font-medium text-xs',
        presentation.chip,
        className,
      )}
    >
      <span className="relative flex size-2">
        {live && status === 'ok' ? (
          <span
            aria-hidden={true}
            className={cn(
              'absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden',
              presentation.dot,
            )}
          />
        ) : null}
        <span
          aria-hidden={true}
          className={cn('relative inline-flex size-2 rounded-full', presentation.dot)}
        />
      </span>
      {presentation.label}
    </span>
  );
}
