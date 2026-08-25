import { createRoute } from 'honox/factory';
import { AuthShell } from '@/components/auth/AuthShell';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { config } from '@/configs';
import AuthErrorSummary from '@/islands/auth/AuthErrorSummary';
import PasswordField from '@/islands/auth/PasswordField';
import { safeRedirect } from '@/lib/auth/cookie';

/**
 * Sign in.
 *
 * A plain `<form>` that posts and redirects. No client-side validation, no fetch, no state:
 * the only JavaScript on the page is the password visibility toggle, and the form works
 * without it. A failed attempt comes back as a fresh page load carrying `?error=<kind>`.
 */
export default createRoute((c) => {
  // Already signed in? There is nothing to do here.
  if (c.get('user') !== null) {
    return c.redirect(safeRedirect(c.req.query('next')), 303);
  }

  const next = safeRedirect(c.req.query('next'));
  const error = c.req.query('error') ?? null;

  return c.render(
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to open your tree and pick up where you left off."
      footer={
        <>
          New here?{' '}
          <a
            href={`/signup?next=${encodeURIComponent(next)}`}
            className="font-medium text-primary underline underline-offset-4 hover:no-underline"
          >
            Create an account
          </a>
        </>
      }
    >
      <AuthErrorSummary kind={error} fieldId="email" />

      {config.oauth.google.configured ? (
        <>
          <GoogleSignIn next={next} label="Continue with Google" />
          <div className="my-6 flex items-center gap-4">
            <Separator className="flex-1" />
            <span className="text-muted-foreground text-xs uppercase tracking-wider">or</span>
            <Separator className="flex-1" />
          </div>
        </>
      ) : null}

      {/*
        `flex` + `gap`, not `space-y`. Islands render inside a `<honox-island>` wrapper set to
        `display: contents` (style.css), and a contents box has no margins for `space-y` to
        put a gap on — but `gap` spaces the island's own children, which is what is wanted.
      */}
      <form method="post" action="/api/v1/auth/signin" className="flex flex-col gap-5">
        {/* Carried through the post so the redirect lands where the visitor was headed. */}
        <input type="hidden" name="next" value={next} />

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required={true}
            // An address is not a word: spell-check and autocorrect only ever damage it.
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            aria-invalid={error !== null}
            placeholder="you@example.com"
            className="min-h-11"
          />
        </div>

        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="current-password"
          invalid={error !== null}
        />

        <Button type="submit" size="lg" className="min-h-11 w-full">
          Sign In
        </Button>
      </form>
    </AuthShell>,
    { title: 'Sign in', surface: 'marketing' },
  );
});
