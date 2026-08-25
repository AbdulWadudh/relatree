import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';

/**
 * Marketing and legal page frame. The root viewport still does not scroll — this `<main>` is
 * the single scroll container, matching the discipline `AppShell` enforces for the app itself.
 */
export function PageShell({
  children,
  signedIn = false,
}: {
  readonly children: ReactNode;
  /** Threaded through to the header so it can offer the right primary action. */
  readonly signedIn?: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <main
        id="main"
        // Scopes the marketing theme. See `[data-surface='marketing']` in style.css.
        data-surface="marketing"
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
      >
        <SiteHeader signedIn={signedIn} />
        {children}
        <SiteFooter />
      </main>
    </div>
  );
}

interface LegalPageProps {
  readonly signedIn?: boolean;
  readonly title: string;
  readonly updated: string;
  readonly summary: string;
  readonly children: ReactNode;
}

/**
 * Legal pages get a plain-language summary above the document. A policy nobody reads protects
 * nobody, and this product asks people to upload other people's birthdates.
 */
export function LegalPage({ signedIn, title, updated, summary, children }: LegalPageProps) {
  return (
    <PageShell signedIn={signedIn}>
      <article className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8">
          <h1 className="text-balance font-heading font-semibold text-3xl tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 text-muted-foreground text-xs">Last updated {updated}</p>
          <p className="mt-5 text-pretty rounded-lg border border-border bg-muted/40 p-4 text-sm leading-relaxed">
            <span className="font-medium">In short: </span>
            {summary}
          </p>
        </header>

        {/*
          Scoped typography rather than a prose plugin: `max-w-[65ch]` keeps the measure in the
          65–75 character band, and headings get scroll-margin so in-page anchors clear the
          sticky header.
        */}
        <div className="max-w-[65ch] space-y-6 text-sm leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_a]:scroll-mt-24 [&_h2]:scroll-mt-24 [&_h2]:pt-2 [&_h2]:font-heading [&_h2]:font-semibold [&_h2]:text-foreground [&_h2]:text-lg [&_li]:ms-5 [&_li]:list-disc [&_p]:text-foreground/85 [&_ul]:space-y-2 [&_ul]:text-foreground/85">
          {children}
        </div>
      </article>
    </PageShell>
  );
}
