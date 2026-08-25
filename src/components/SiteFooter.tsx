import { BrandMark } from '@/components/Brand';
import { config } from '@/configs';

interface FooterLink {
  readonly href: string;
  readonly label: string;
}

interface FooterGroup {
  readonly title: string;
  readonly links: readonly FooterLink[];
}

const GROUPS: readonly FooterGroup[] = [
  {
    title: 'Product',
    links: [
      { href: '/t/demo', label: 'Open a tree' },
      { href: '/status', label: 'Service status' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
    ],
  },
];

/*
 * 36px rather than 44px. The links sit flush, so the target height *is* the visual spacing
 * between them: 44px around 20px of text left 24px of empty box between Privacy and Terms.
 * 36px still clears the 24px WCAG 2.5.8 AA minimum, though it is below the 44px AAA figure.
 */
const LINK_CLASS =
  '-ms-2 inline-flex items-center rounded-md px-2 text-muted-foreground text-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/**
 * Built at 375px first and allowed to widen, rather than a desktop row squeezed down.
 *
 * The brand is set as the mark plus live text instead of the full lockup: the lockup is a
 * fixed-colour asset whose darkest glyphs are deep navy, so it cannot be trusted to survive
 * a dark footer, and text in the heading face reads correctly on either ground.
 */
export function SiteFooter() {
  return (
    <footer className="relative z-10 shrink-0 border-border/60 border-t bg-background">
      <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="grid gap-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-16">
          <div className="sm:max-w-xs">
            <a
              href="/"
              aria-label={`${config.app.name} — home`}
              className="-ms-1 inline-flex min-h-11 items-center gap-2.5 rounded-md px-1 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <BrandMark className="h-7 w-7" />
              <span
                translate="no"
                className="font-heading font-semibold text-lg tracking-tight"
              >
                {config.app.name}
              </span>
            </a>
            <p className="mt-3 text-pretty text-muted-foreground text-sm leading-relaxed">
              A family graph that re-reads every name, every relationship and every path around
              whoever you are looking through.
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex justify-between gap-8 sm:grid sm:grid-cols-2 sm:justify-normal sm:gap-16"
          >
            {GROUPS.map((group) => (
              <div key={group.title}>
                <h2 className="font-heading font-semibold text-foreground text-xs uppercase tracking-wider">
                  {group.title}
                </h2>
                <ul className="mt-2">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a href={link.href} className={LINK_CLASS}>
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-border/60 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs">
            {config.app.name} v{config.app.version} &middot; Building in the open
          </p>
          <p className="text-muted-foreground text-xs">Living people are never published.</p>
        </div>
      </div>
    </footer>
  );
}
