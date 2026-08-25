import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Google's mark, inline rather than from an icon set.
 *
 * Brand assets must keep their own colours, so this cannot come from the monochrome icon
 * library the rest of the product uses. `aria-hidden` because the button already says "Google".
 */
function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-4 shrink-0" aria-hidden={true} focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

interface GoogleSignInProps {
  /** Same-origin path to return to. Validated server-side by `safeRedirect`. */
  readonly next: string;
  readonly label: string;
}

/**
 * A link, not a form: starting OAuth is a navigation to `/api/v1/auth/google`, which issues
 * the redirect to Google. It is also the non-cognitive authentication path WCAG 2.2 asks for
 * alongside a password field.
 */
export function GoogleSignIn({ next, label }: GoogleSignInProps) {
  const href = `/api/v1/auth/google?next=${encodeURIComponent(next)}`;

  return (
    <a
      href={href}
      className={cn(
        buttonVariants({ variant: 'outline', size: 'lg' }),
        'min-h-11 w-full gap-2.5',
      )}
    >
      <GoogleMark />
      {label}
    </a>
  );
}
