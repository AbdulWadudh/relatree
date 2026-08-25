import { config } from '@/configs';
import { Logger } from './logger';
import { OpenObserveTransport } from './transport';

/**
 * The process-wide server logger.
 *
 * Built lazily and once. The remote transport is attached only when observability is enabled
 * *and* fully credentialed — a half-configured endpoint would buffer records for a backend
 * that will never accept them, so the console is the honest fallback rather than a silent
 * queue. The transport itself already guarantees a failed flush never reaches the caller.
 */
let instance: Logger | null = null;

function buildTransport(): OpenObserveTransport | undefined {
  const o = config.observability;
  if (!o.enabled || o.organization === undefined || o.authorization === undefined) {
    return undefined;
  }
  return new OpenObserveTransport({
    endpoint: o.endpoint,
    organization: o.organization,
    stream: o.logStream,
    authorization: o.authorization,
    batchSize: o.batchSize,
    flushIntervalMs: o.flushIntervalMs,
  });
}

export function serverLogger(): Logger {
  if (instance !== null) return instance;
  const transport = buildTransport();
  instance = new Logger({
    level: config.observability.logLevel,
    service: config.app.name.toLowerCase(),
    env: config.app.env,
    version: config.app.version,
    console: true,
    sanitize: config.observability.sanitize,
    ...(transport === undefined ? {} : { transport }),
  });
  return instance;
}
