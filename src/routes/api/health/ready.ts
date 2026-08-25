import { createRoute } from 'honox/factory';
import { httpStatusFor } from '@/lib/health';
import { buildReadinessReport } from '@/lib/readiness';

/**
 * Readiness. Returns 503 when a dependency is down so a load balancer can pull the instance
 * without a human deciding. Unconfigured dependencies report as such and do not fail the
 * check — see lib/health.ts.
 */
export default createRoute(async (c) => {
  const report = await buildReadinessReport();
  return c.json(report, httpStatusFor(report.status));
});
