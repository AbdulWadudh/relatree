import { BrandMark } from '@/components/Brand';
import { CTA_INTERACTION, QUIET_INTERACTION } from '@/components/landing/utils/motion-tokens';
import { Button } from '@/components/ui/button';
import { config } from '@/configs';
import ScrollProgress from '@/islands/landing/ScrollProgress';

/**
 * Marketing chrome. Deliberately thin: on a phone every persistent pixel competes with the
 * canvas, and the only navigation that earns its place before sign-up is the primary action.
 *
 * The page beneath it is scroll-driven and long, so the header carries a position readout
 * along its bottom edge. That is the one concession to the scroll experience; everything
 * else here stays static.
 */
interface SiteHeaderProps {
  /**
   * Whether the visitor has a session. Passed down from the route rather than read here: a
   * presentational component has no access to the request, and this must be decided on the
   * server so the correct action is in the HTML rather than swapped in after hydration.
   */
  readonly signedIn?: boolean;
}

export function SiteHeader({ signedIn = false }: SiteHeaderProps) {
  // The notch inset lives on the header, not on the bar. Putting it in the bar's own padding
  // made the top 0 and the bottom 8px on every device without a notch, so nothing was ever
  // vertically centred. The bar keeps a plain balanced `py-2`.
  return (
    <header className="sticky top-0 z-40 shrink-0 border-border/60 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-2 sm:px-6">
        {/*
          The mark plus live text, not the full lockup: the lockup's darkest glyphs are deep
          navy and disappear against the marketing surface's charcoal ground. Text in the
          heading face inherits the surface token instead, so it reads on either theme.
        */}
        <a
          href="/"
          aria-label={`${config.app.name}, home`}
          className="-ms-1 inline-flex min-h-11 items-center gap-2.5 rounded-md px-1 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <BrandMark className="h-7 w-7" />
          <span
            translate="no"
            className="font-heading font-semibold text-base tracking-tight sm:text-lg"
          >
            {config.app.name}
          </span>
        </a>
        <nav aria-label="Primary" className="ms-auto flex items-center gap-1 sm:gap-2">
          <Button
            variant="ghost"
            size="sm"
            className={`hidden sm:inline-flex ${QUIET_INTERACTION}`}
            nativeButton={false}
            render={<a href="/demo">Demo</a>}
          />
          {/*
            One primary action, and which one depends on whether there is anything to open.
            Offering "Open a tree" to a signed-out visitor sends them to an empty canvas with
            no way back in, which is how the product managed to have no visible way to sign in
            at all.
          */}
          <Button
            size="sm"
            className={CTA_INTERACTION}
            nativeButton={false}
            render={signedIn ? <a href="/trees">Open a tree</a> : <a href="/signin">Sign In</a>}
          />
        </nav>
      </div>
      <ScrollProgress />
    </header>
  );
}
