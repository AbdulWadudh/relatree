/**
 * Telemetry sanitisation.
 *
 * `sanitize` always makes a value safe to serialise — bounded depth, cycles resolved, Errors
 * unwrapped — because a logging call must never be the thing that fails a request.
 *
 * Redaction on top of that is *optional*, because OpenObserve is self-hosted here and full
 * detail is more useful than masked detail when no third party can read it. Both switches are
 * env-driven (`TELEMETRY_REDACT_FIELDS`, `TELEMETRY_SCRUB_IDS`) so a deployment that shares
 * its instance, or ships logs off-box, can turn them on without a code change.
 */

const REDACTED = '[redacted]';
const MAX_DEPTH = 6;

/** Matched case-insensitively against the whole key, after stripping `_` and `-`. */
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'tokenhash',
  'sealedkey',
  'apikey',
  'secret',
  'secretkey',
  'authorization',
  'cookie',
  'setcookie',
  'sessionid',
  'email',
  'givenname',
  'familyname',
  'displayname',
  'nickname',
  'alsoknownas',
  'birthdate',
  'birthplace',
  'deathdate',
  'deathplace',
  'notes',
  'gedcomxref',
  'rawextraction',
]);

/**
 * Always redacted, even with `redactKeys` off. Credentials are never useful in a log line and
 * a leaked one is not recoverable by trusting the network boundary.
 */
const ALWAYS_SENSITIVE = new Set([
  'password',
  'passwordhash',
  'token',
  'tokenhash',
  'sealedkey',
  'apikey',
  'secret',
  'secretkey',
  'authorization',
  'cookie',
  'setcookie',
]);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** Opaque share/session tokens: long unbroken base64url runs. */
const OPAQUE_TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;

export interface SanitizeOptions {
  /** Replace person and account fields with `[redacted]`. Default `false`. */
  readonly redactKeys?: boolean;
  /** Replace UUIDs found inside string values. Default `false`. */
  readonly scrubIds?: boolean;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[_-]/g, '');
}

export function isSensitiveKey(key: string, redactKeys = true): boolean {
  const normalized = normalizeKey(key);
  return redactKeys ? SENSITIVE_KEYS.has(normalized) : ALWAYS_SENSITIVE.has(normalized);
}

/**
 * Replaces identifiers in a URL with placeholders so views aggregate instead of fanning out
 * into one row per person. Applied to RUM view URLs only when `RUM_SCRUB_URLS` is on.
 */
export function scrubUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw, 'https://placeholder.invalid');
  } catch {
    return REDACTED;
  }

  const path = url.pathname.replace(UUID, ':id').replace(OPAQUE_TOKEN, ':token');

  const params = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (isSensitiveKey(key)) {
      params.set(key, REDACTED);
    } else {
      params.set(key, value.replace(UUID, ':id').replace(OPAQUE_TOKEN, ':token'));
    }
  }

  const query = params.toString();
  const suffix = query.length === 0 ? '' : `?${query}`;
  return raw.startsWith('/') ? `${path}${suffix}` : `${url.origin}${path}${suffix}`;
}

export function sanitize(
  value: unknown,
  options: SanitizeOptions = {},
  depth = 0,
  seen = new WeakSet<object>(),
): unknown {
  if (depth > MAX_DEPTH) return '[truncated]';
  if (value === null || typeof value !== 'object') return scrubScalar(value, options);

  if (seen.has(value)) return '[circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((entry) => sanitize(entry, options, depth + 1, seen));
  }

  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    out[key] = isSensitiveKey(key, options.redactKeys ?? false)
      ? REDACTED
      : sanitize(entry, options, depth + 1, seen);
  }
  return out;
}

function scrubScalar(value: unknown, options: SanitizeOptions): unknown {
  if (typeof value !== 'string' || options.scrubIds !== true) return value;
  return value.replace(UUID, ':id');
}
