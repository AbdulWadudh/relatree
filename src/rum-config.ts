import { config } from '@/configs';
import type { RumConfig } from '@/lib/observability/rum';

/**
 * Server-side only. Returns null when RUM is off or unconfigured, so the renderer emits
 * nothing rather than shipping a half-filled config the SDK would reject at runtime.
 */
export function buildRumConfig(): RumConfig | null {
  const { rum } = config.observability;
  if (!rum.enabled) return null;
  if (rum.applicationId === undefined || rum.clientToken === undefined) return null;
  if (config.observability.organization === undefined) return null;

  return {
    applicationId: rum.applicationId,
    clientToken: rum.clientToken,
    site: config.observability.site,
    organizationIdentifier: config.observability.organization,
    service: `${config.app.name.toLowerCase()}-web`,
    env: config.app.env,
    version: config.app.version,
    apiVersion: rum.apiVersion,
    insecureHTTP: config.observability.insecureHTTP,
    sessionSampleRate: rum.sessionSampleRate,
    sessionReplaySampleRate: rum.sessionReplaySampleRate,
    trackUserInteractions: rum.trackUserInteractions,
    trackResources: rum.trackResources,
    trackLongTasks: rum.trackLongTasks,
    forwardErrorsToLogs: rum.forwardErrorsToLogs,
    privacyLevel: rum.privacyLevel,
    scrubUrls: rum.scrubUrls,
  };
}

/** `</script>` inside JSON would close the tag early. */
export function serializeRumConfig(value: RumConfig): string {
  return JSON.stringify(value).replace(/</g, '\u003c');
}
