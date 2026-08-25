import type { ReactNode } from 'react';
import { BrandMark } from '@/components/Brand';
import { ScrollArea } from '@/components/ui/scroll-area';

interface AuthShellProps {
  readonly title: string;
  readonly subtitle: string;
  readonly children: ReactNode;
  /** The "no account yet?" line beneath the card. */
  readonly footer: ReactNode;
}

/**
 * The frame for sign-in and sign-up.
 *
 * Carries `data-surface="marketing"` so these pages continue the landing page rather than
 * dropping into the app's light theme — they are still the outside of the product, and a
 * visitor arriving from the hero should not feel the lights come on.
 *
 * The root viewport still does not scroll: the shell is a fixed-height column and the
 * `ScrollArea` inside it is the only scroll container, which is what keeps the layout honest
 * when a keyboard opens on a short phone viewport.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <main
        id="main"
        data-surface="marketing"
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        {/* Mixed from the surface tokens, same as the landing page's ground. */}
        <div
          aria-hidden={true}
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'var(--surface-glow)' }}
        />

        <ScrollArea className="h-full">
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
            {/*
              Mark plus live text, not the wordmark lockup. The lockup is a fixed-colour asset
              whose darkest glyphs are deep navy — legible on a light surface and very nearly
              invisible on this one — and recolouring a brand asset is not an option. The site
              header solves it the same way.
            */}
            <a
              href="/"
              aria-label="Relatree — home"
              className="-ms-1 mb-8 inline-flex min-h-11 items-center gap-2.5 self-start rounded-md px-1 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <BrandMark className="h-7 w-7" />
              <span className="font-heading font-semibold text-base tracking-tight">
                Relatree
              </span>
            </a>

            <h1 className="text-balance font-heading font-semibold text-2xl tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-pretty text-muted-foreground text-sm leading-relaxed">
              {subtitle}
            </p>

            <div className="mt-8">{children}</div>

            <p className="mt-8 text-muted-foreground text-sm">{footer}</p>
          </div>
        </ScrollArea>
      </main>
    </div>
  );
}
