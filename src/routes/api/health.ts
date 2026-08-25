import { createRoute } from 'honox/factory';
import { config } from '@/configs';
import { uptimeSeconds } from '@/lib/health';

/**
 * Liveness. Deliberately cheap and dependency-free: it answers "is this process running",
 * which is the only question a restart policy should act on.
 */
export default createRoute((c) =>
  c.json({
    status: 'ok',
    service: config.app.name.toLowerCase(),
    version: config.app.version,
    env: config.app.env,
    uptimeSeconds: uptimeSeconds(),
    checkedAt: new Date().toISOString(),
  }),
);
