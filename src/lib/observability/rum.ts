import { openobserveLogs } from '@openobserve/browser-logs';
import { openobserveRum } from '@openobserve/browser-rum';
import { scrubUrl } from './redact';

export type PrivacyLevel = 'allow' | 'mask-user-input' | 'mask';

/** Serialised server-side into `#rum-config` and read back in the browser. */
export interface RumConfig {
  readonly applicationId: string;
  readonly clientToken: string;
  readonly site: string;
  readonly organizationIdentifier: string;
  readonly service: string;
  readonly env: string;
  readonly version: string;
  readonly apiVersion: string;
  readonly insecureHTTP: boolean;
  readonly sessionSampleRate: number;
  readonly sessionReplaySampleRate: number;
  readonly trackUserInteractions: boolean;
  readonly trackResources: boolean;
  readonly trackLongTasks: boolean;
  readonly forwardErrorsToLogs: boolean;
  readonly privacyLevel: PrivacyLevel;
  /** Collapse ids in view URLs before send. Off by default; the instance is self-hosted. */
  readonly scrubUrls: boolean;
}

export interface RumUser {
  readonly id: string;
  readonly name?: string;
  readonly email?: string;
}

export const RUM_CONFIG_ELEMENT_ID = 'rum-config';

export function readRumConfig(doc: Document = document): RumConfig | null {
  const element = doc.getElementById(RUM_CONFIG_ELEMENT_ID);
  if (element === null || element.textContent === null) return null;
  try {
    return JSON.parse(element.textContent) as RumConfig;
  } catch {
    return null;
  }
}

let started = false;

export function initObservability(config: RumConfig): void {
  if (started) return;
  started = true;

  const shared = {
    clientToken: config.clientToken,
    site: config.site,
    organizationIdentifier: config.organizationIdentifier,
    service: config.service,
    env: config.env,
    version: config.version,
    insecureHTTP: config.insecureHTTP,
    apiVersion: config.apiVersion,
  };

  openobserveRum.init({
    ...shared,
    applicationId: config.applicationId,
    sessionSampleRate: config.sessionSampleRate,
    sessionReplaySampleRate: config.sessionReplaySampleRate,
    trackUserInteractions: config.trackUserInteractions,
    trackResources: config.trackResources,
    trackLongTasks: config.trackLongTasks,
    defaultPrivacyLevel: config.privacyLevel,
    ...(config.scrubUrls
      ? {
          beforeSend: (event: unknown) => {
            scrubEvent(event);
            return true;
          },
        }
      : {}),
  });

  // Browser logs are a separate SDK; `forwardErrorsToLogs` is what captures uncaught
  // exceptions and unhandled rejections, which RUM alone does not report as logs.
  openobserveLogs.init({
    ...shared,
    forwardErrorsToLogs: config.forwardErrorsToLogs,
  });

  if (config.sessionReplaySampleRate > 0) {
    openobserveRum.startSessionReplayRecording();
  }
}

/** Attach the signed-in user so sessions are attributable. Call after auth resolves. */
export function identify(user: RumUser): void {
  if (!started) return;
  openobserveRum.setUser({ id: user.id, name: user.name, email: user.email });
}

export function clearIdentity(): void {
  if (!started) return;
  openobserveRum.clearUser();
}

/**
 * URLs carry `treeId` and `?focus=personId`. Only applied when `RUM_SCRUB_URLS` is on — left
 * off, every view is keyed by a person, which is detailed but does not aggregate.
 */
function scrubEvent(event: unknown): void {
  if (typeof event !== 'object' || event === null) return;
  const record = event as Record<string, unknown>;

  for (const key of ['view', 'resource'] as const) {
    const section = record[key];
    if (typeof section !== 'object' || section === null) continue;
    const target = section as Record<string, unknown>;
    if (typeof target.url === 'string') target.url = scrubUrl(target.url);
    if (typeof target.referrer === 'string') target.referrer = scrubUrl(target.referrer);
  }
}
