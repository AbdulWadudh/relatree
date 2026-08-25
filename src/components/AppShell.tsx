import type { ReactNode } from 'react';
import { BrandHomeLink } from '@/components/Brand';

interface AppShellProps {
  readonly title: string;
  /** Replace the title with the brand lockup. Home and marketing surfaces only. */
  readonly branded?: boolean;
  readonly subtitle?: string;
  /** Static chrome pinned to the block-start edge. Never scrolls. */
  readonly toolbar?: ReactNode;
  readonly children: ReactNode;
}

/**
 * The one layout primitive that enforces viewport discipline: the shell is a fixed-height
 * flex column, chrome is `shrink-0`, and the single `min-h-0` region is the only thing that
 * may scroll. Every page composes this rather than re-deriving the rule.
 */
export function AppShell({
  title,
  subtitle,
  toolbar,
  branded = false,
  children,
}: AppShellProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-3 border-border border-b px-4 pt-[env(safe-area-inset-top)] pb-2">
        <div className="min-w-0 flex-1">
          {branded ? (
            <>
              <BrandHomeLink />
              {/*
                The logo names the product, not the page. Keeping the page title as a visually
                hidden h1 preserves document structure without duplicating the brand on screen.
              */}
              <h1 className="sr-only">{title}</h1>
            </>
          ) : (
            <h1 className="truncate font-semibold text-base leading-tight">{title}</h1>
          )}
          {subtitle === undefined ? null : (
            <p className="truncate text-muted-foreground text-xs">{subtitle}</p>
          )}
        </div>
        {toolbar === undefined ? null : (
          <div className="flex shrink-0 items-center gap-2">{toolbar}</div>
        )}
      </header>

      <main id="main" className="relative min-h-0 flex-1 overflow-hidden">
        {children}
      </main>
    </div>
  );
}
