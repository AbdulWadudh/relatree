import { useEffect, useRef } from 'react';
import { messageForKind } from '@/lib/auth/types';

interface AuthErrorSummaryProps {
  /** The failure kind carried back on the redirect, or null when the form is untouched. */
  readonly kind: string | null;
  /** `id` of the field to send the reader to. */
  readonly fieldId: string;
}

/**
 * The error summary for a failed sign-in or sign-up.
 *
 * These forms post and redirect, so a rejected attempt arrives as a **fresh page load** with no
 * client state. The summary therefore has to be announced (`role="alert"`), reachable
 * (`tabIndex={-1}` plus focus on arrival), and lead somewhere (a link to the field). It never
 * replaces the field-level state; the inputs still carry `aria-invalid`.
 *
 * An island purely to call `.focus()`, because moving focus to the summary after a failed
 * submit is the documented WCAG 2.2 pattern and `autoFocus` is — correctly — a lint error
 * everywhere else. It costs nothing on the happy path: with no error there is no element, so
 * nothing hydrates.
 */
export default function AuthErrorSummary({ kind, fieldId }: AuthErrorSummaryProps) {
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    summary.current?.focus();
  }, []);

  if (kind === null) return null;

  return (
    <div
      ref={summary}
      role="alert"
      tabIndex={-1}
      className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-destructive/50"
    >
      <p className="font-medium text-foreground">There is a problem</p>
      <p className="mt-1 text-muted-foreground leading-relaxed">{messageForKind(kind)}</p>
      <a
        href={`#${fieldId}`}
        className="mt-2 inline-block font-medium text-primary underline underline-offset-4 hover:no-underline"
      >
        Go to the form
      </a>
    </div>
  );
}
