import { createRoute } from 'honox/factory';
import { PageShell } from '@/components/PageShell';
import LiveStatus from '@/islands/status/LiveStatus';
import { buildReadinessReport } from '@/lib/readiness';

export default createRoute(async (c) => {
  // Rendered server-side so the page is complete and crawlable before hydration; the island
  // only takes over the refreshing.
  const report = await buildReadinessReport();
  const signedIn = c.get('user') !== null;

  return c.render(
    <PageShell signedIn={signedIn}>
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8">
          <h1 className="text-balance font-heading font-semibold text-3xl tracking-tight sm:text-4xl">
            Service status
          </h1>
          <p className="mt-2 text-pretty text-muted-foreground text-sm leading-relaxed">
            Live readiness for this deployment. The same report backs{' '}
            <a href="/api/health/ready" className="underline underline-offset-4">
              /api/health/ready
            </a>
            , which returns 503 when a component is down.
          </p>
        </header>

        <LiveStatus initial={report} />
      </div>
    </PageShell>,
    { title: 'Status', surface: 'marketing' },
  );
});
