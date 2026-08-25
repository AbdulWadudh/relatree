import { z } from 'zod';

/**
 * Empty environment variables are absent, not empty. Without this filter `z.coerce.number()`
 * turns `PORT=""` into `0` and the server binds to a random port instead of failing.
 */
/*
 * Vite loads `vite.config.ts` through Node, where `Bun` is undefined, so the source is
 * resolved rather than assumed. Everything downstream still runs on Bun.
 */
const envSource: Record<string, string | undefined> =
  typeof Bun === 'undefined' ? process.env : Bun.env;

const rawEnv = Object.fromEntries(
  Object.entries(envSource).filter(([, value]) => value !== undefined && value.trim() !== ''),
);

const csv = (value: string): readonly string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

const port = z.coerce.number().int().positive().max(65_535);
const count = z.coerce.number().int().positive();

const DEFAULT_PORT = 3000;

const APP_NAME = 'Relatree';

const BYTES_PER_MB = 1024 * 1024;
const APP_NAME_LOWERCASE = APP_NAME.toLowerCase();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_BASE_URL: z.url().default(`http://localhost:${DEFAULT_PORT}`),
  APP_DEFAULT_LOCALE: z.string().default('en-US'),

  PORT: port.default(DEFAULT_PORT),
  HOST: z.string().default('localhost'),
  ALLOWED_HOSTS: z.string().default('').transform(csv),

  GEL_DSN: z.string().optional(),
  GEL_INSTANCE: z.string().optional(),
  /** PEM contents of the server's self-signed CA. Preferred over disabling verification. */
  GEL_TLS_CA: z.string().optional(),
  GEL_CLIENT_TLS_SECURITY: z
    .enum(['default', 'strict', 'no_host_verification', 'insecure'])
    .default('default'),
  GEL_CLIENT_CONCURRENCY: count.default(10),

  SESSION_COOKIE_NAME: z.string().default(`${APP_NAME_LOWERCASE}_session`),
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  SESSION_TTL_DAYS: count.default(30),
  SESSION_COOKIE_SECURE: z.stringbool().optional(),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.url().optional(),

  /** 32 bytes of hex. Seals user-supplied provider keys — see lib/vault/seal.ts. */
  VAULT_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, 'must be 64 hex characters (32 bytes)')
    .optional(),

  S3_ENDPOINT: z.url().optional(),
  S3_BUCKET: z.string().default(`${APP_NAME_LOWERCASE}-media`),
  S3_REGION: z.string().default('auto'),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  MEDIA_MAX_UPLOAD_MB: count.default(20),

  // --- Observability (OpenObserve, self-hosted) ---
  OBSERVABILITY_ENABLED: z.stringbool().default(false),
  OPENOBSERVE_URL: z.url().default('https://openobserve.k79.quest'),
  OPENOBSERVE_ORG: z.string().optional(),
  OPENOBSERVE_LOG_STREAM: z.string().default('relatree_logs'),
  /** Full header value, e.g. `Basic <base64>`, straight from the Ingestion page. */
  OPENOBSERVE_AUTH_TOKEN: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_BATCH_SIZE: count.default(100),
  LOG_FLUSH_INTERVAL_MS: count.default(5_000),

  /*
   * Detail switches. Off by default: the instance is self-hosted, so full detail is more
   * useful than masked detail. Turn on if the instance is ever shared or logs leave the box.
   */
  TELEMETRY_REDACT_FIELDS: z.stringbool().default(false),
  TELEMETRY_SCRUB_IDS: z.stringbool().default(false),

  // --- RUM ---
  RUM_ENABLED: z.stringbool().default(false),
  RUM_APPLICATION_ID: z.string().optional(),
  RUM_CLIENT_TOKEN: z.string().optional(),
  RUM_SESSION_SAMPLE_RATE: z.coerce.number().min(0).max(100).default(100),
  RUM_SESSION_REPLAY_SAMPLE_RATE: z.coerce.number().min(0).max(100).default(20),
  RUM_TRACK_USER_INTERACTIONS: z.stringbool().default(true),
  RUM_TRACK_RESOURCES: z.stringbool().default(true),
  RUM_TRACK_LONG_TASKS: z.stringbool().default(true),
  RUM_FORWARD_ERRORS_TO_LOGS: z.stringbool().default(true),
  RUM_PRIVACY_LEVEL: z.enum(['allow', 'mask-user-input', 'mask']).default('allow'),
  RUM_SCRUB_URLS: z.stringbool().default(false),

  CANVAS_DEFAULT_RADIUS: count.default(2),
  CANVAS_EXPAND_CONFIRM_THRESHOLD: count.default(150),
  CANVAS_EXPAND_HARD_LIMIT: count.default(1_200),

  RELATIONS_MAX_PATHS: count.default(4),
  RELATIONS_MAX_DEPTH: count.default(8),

  INVITE_TTL_DAYS: count.default(14),
  INVITE_DEFAULT_MAX_USES: count.default(1),
});

const parsed = EnvSchema.safeParse(rawEnv);
if (!parsed.success) {
  // One aggregated failure listing every bad variable, rather than one throw per variable.
  const details = parsed.error.issues
    .map((issue) => `  ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const env = parsed.data;
const isProduction = env.NODE_ENV === 'production';

export const config = {
  app: {
    name: APP_NAME,
    description: 'The viral, mobile-first family graph',
    version: '0.0.1',
    baseUrl: env.APP_BASE_URL,
    env: env.NODE_ENV,
    isProduction,
    defaultLocale: env.APP_DEFAULT_LOCALE,
  },

  server: {
    port: env.PORT,
    host: env.HOST,
    allowedHosts: env.ALLOWED_HOSTS,
  },

  api: { version: 'v1' },

  database: {
    dsn: env.GEL_DSN,
    instance: env.GEL_INSTANCE,
    tlsCa: env.GEL_TLS_CA,
    tlsSecurity: env.GEL_CLIENT_TLS_SECURITY,
    concurrency: env.GEL_CLIENT_CONCURRENCY,
  },

  session: {
    cookieName: env.SESSION_COOKIE_NAME,
    cookieDomain: env.SESSION_COOKIE_DOMAIN,
    ttlSeconds: env.SESSION_TTL_DAYS * 86_400,
    secure: env.SESSION_COOKIE_SECURE ?? isProduction,
  },

  oauth: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: env.GOOGLE_REDIRECT_URI ?? `${env.APP_BASE_URL}/api/v1/auth/google/callback`,
      configured: env.GOOGLE_CLIENT_ID !== undefined && env.GOOGLE_CLIENT_SECRET !== undefined,
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
      scope: 'openid email profile',
    },
  },

  vault: {
    keyHex: env.VAULT_KEY,
  },

  media: {
    endpoint: env.S3_ENDPOINT,
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    /** Human-facing limit, for upload copy like "Max 20 MB". */
    maxUploadMb: env.MEDIA_MAX_UPLOAD_MB,
    /** Derived, for comparing against `File.size`. */
    maxUploadBytes: env.MEDIA_MAX_UPLOAD_MB * BYTES_PER_MB,
    /** Accepted at upload. HEIC is transcoded to JPEG before any vision call. */
    acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
    /** What the providers themselves accept as image input. */
    visionMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  },

  /** OpenObserve. See lib/observability/ and ARCHITECTURE.md §9. */
  observability: {
    enabled: env.OBSERVABILITY_ENABLED,
    endpoint: env.OPENOBSERVE_URL,
    /** Host only, for the browser SDKs' `site` option. */
    site: new URL(env.OPENOBSERVE_URL).host,
    insecureHTTP: new URL(env.OPENOBSERVE_URL).protocol === 'http:',
    organization: env.OPENOBSERVE_ORG,
    logStream: env.OPENOBSERVE_LOG_STREAM,
    authorization: env.OPENOBSERVE_AUTH_TOKEN,
    logLevel: env.LOG_LEVEL,
    batchSize: env.LOG_BATCH_SIZE,
    flushIntervalMs: env.LOG_FLUSH_INTERVAL_MS,
    sanitize: {
      redactKeys: env.TELEMETRY_REDACT_FIELDS,
      scrubIds: env.TELEMETRY_SCRUB_IDS,
    },
    rum: {
      enabled: env.RUM_ENABLED,
      applicationId: env.RUM_APPLICATION_ID,
      apiVersion: 'v1',
      clientToken: env.RUM_CLIENT_TOKEN,
      sessionSampleRate: env.RUM_SESSION_SAMPLE_RATE,
      sessionReplaySampleRate: env.RUM_SESSION_REPLAY_SAMPLE_RATE,
      trackUserInteractions: env.RUM_TRACK_USER_INTERACTIONS,
      trackResources: env.RUM_TRACK_RESOURCES,
      trackLongTasks: env.RUM_TRACK_LONG_TASKS,
      forwardErrorsToLogs: env.RUM_FORWARD_ERRORS_TO_LOGS,
      privacyLevel: env.RUM_PRIVACY_LEVEL,
      scrubUrls: env.RUM_SCRUB_URLS,
    },
  },

  canvas: {
    defaultRadius: env.CANVAS_DEFAULT_RADIUS,
    expandConfirmThreshold: env.CANVAS_EXPAND_CONFIRM_THRESHOLD,
    expandHardLimit: env.CANVAS_EXPAND_HARD_LIMIT,
  },

  relations: {
    maxPaths: env.RELATIONS_MAX_PATHS,
    maxDepth: env.RELATIONS_MAX_DEPTH,
  },

  invites: {
    ttlDays: env.INVITE_TTL_DAYS,
    defaultMaxUses: env.INVITE_DEFAULT_MAX_USES,
  },

  assets: {
    favicon: '/logo_x32.ico',
    /** Square mark: apple-touch-icon and social card image. */
    mark: '/logo_x512.webp',
    /** Full wordmark lockup. Light surfaces only — see components/Brand.tsx. */
    wordmark: '/full_logo.webp',
  },
  theme: { storageKey: `${APP_NAME_LOWERCASE}-theme` },
} as const;

/**
 * Secrets stay optional at import time so `bun test` and schema tooling run without a full
 * environment. Production must not boot without them — `app/server.ts` calls this before
 * `Bun.serve`.
 */
export function assertProductionSecrets(): void {
  if (!config.app.isProduction) return;

  const missing: string[] = [];
  if (!config.database.dsn && !config.database.instance) {
    missing.push('GEL_DSN or GEL_INSTANCE');
  }
  if (!config.vault.keyHex) missing.push('VAULT_KEY');
  if (!config.media.accessKeyId) missing.push('S3_ACCESS_KEY_ID');
  if (!config.media.secretAccessKey) missing.push('S3_SECRET_ACCESS_KEY');

  if (missing.length > 0) {
    throw new Error(`Missing production configuration: ${missing.join(', ')}`);
  }
}

export default config;

export type AppConfig = typeof config;
export type Env = z.infer<typeof EnvSchema>;
