import { afterAll, describe, expect, test } from 'bun:test';
import { Logger } from '@/lib/observability/logger';
import { isSensitiveKey, sanitize, scrubUrl } from '@/lib/observability/redact';
import { OpenObserveTransport } from '@/lib/observability/transport';

interface Captured {
  readonly path: string;
  readonly authorization: string | null;
  readonly contentType: string | null;
  readonly body: unknown;
}

const captured: Captured[] = [];
let failNext = false;

/** Stands in for OpenObserve so the exact outbound request can be asserted. */
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const url = new URL(request.url);
    captured.push({
      path: url.pathname,
      authorization: request.headers.get('authorization'),
      contentType: request.headers.get('content-type'),
      body: await request.json(),
    });
    if (failNext) {
      failNext = false;
      return new Response('boom', { status: 500 });
    }
    return new Response('ok');
  },
});

const origin = `http://localhost:${server.port}`;

afterAll(() => {
  server.stop(true);
});

function transport(
  overrides: Partial<ConstructorParameters<typeof OpenObserveTransport>[0]> = {},
) {
  return new OpenObserveTransport({
    endpoint: origin,
    organization: 'default',
    stream: 'relatree_logs',
    authorization: `Basic ${btoa('ingest@k79.quest:test-token')}`,
    flushIntervalMs: 10,
    ...overrides,
  });
}

describe('redaction', () => {
  test('strips person and credential fields at any depth', () => {
    const out = sanitize(
      {
        requestId: 'r-1',
        user: {
          email: 'a@b.com',
          display_name: 'Farooq',
          nested: { birth_date: '1950-01-02' },
        },
        auth: { token_hash: 'abc', sealedKey: 'v1.x.y' },
      },
      { redactKeys: true },
    ) as { requestId: unknown; user: Record<string, unknown>; auth: Record<string, unknown> };

    expect(out.user.email).toBe('[redacted]');
    expect(out.user.display_name).toBe('[redacted]');
    expect((out.user.nested as Record<string, unknown>).birth_date).toBe('[redacted]');
    expect(out.auth.token_hash).toBe('[redacted]');
    expect(out.auth.sealedKey).toBe('[redacted]');
    expect(out.requestId).toBe('r-1');
  });

  test('matches keys regardless of case or separator', () => {
    expect(isSensitiveKey('given_name')).toBe(true);
    expect(isSensitiveKey('givenName')).toBe(true);
    expect(isSensitiveKey('GIVEN-NAME')).toBe(true);
    expect(isSensitiveKey('treeId')).toBe(false);
    expect(isSensitiveKey('given_name', false)).toBe(false);
    expect(isSensitiveKey('token', false)).toBe(true);
  });

  test('replaces uuids inside strings only when scrubIds is on', () => {
    const raw = { note: 'person 3f8a1b2c-1111-4222-8333-444455556666 merged' };
    expect(sanitize(raw, { scrubIds: true })).toEqual({ note: 'person :id merged' });
    // Default is off: this instance is self-hosted and full detail is more useful.
    expect(sanitize(raw)).toEqual(raw);
  });

  test('always redacts credentials, even with redactKeys off', () => {
    const out = sanitize({ token: 'abc', display_name: 'Farooq' }) as Record<string, unknown>;
    expect(out.token).toBe('[redacted]');
    expect(out.display_name).toBe('Farooq');
  });

  test('survives cycles and deep nesting instead of throwing', () => {
    const cyclic: Record<string, unknown> = { name: 'root' };
    cyclic.self = cyclic;
    expect(() => sanitize(cyclic)).not.toThrow();
    expect((sanitize(cyclic) as Record<string, unknown>).self).toBe('[circular]');
  });

  test('serialises Error objects usefully', () => {
    const out = sanitize(new Error('nope')) as Record<string, unknown>;
    expect(out.message).toBe('nope');
    expect(out.name).toBe('Error');
  });
});

describe('url scrubbing', () => {
  test('collapses person and tree ids so views aggregate', () => {
    expect(scrubUrl('/t/3f8a1b2c-1111-4222-8333-444455556666')).toBe('/t/:id');
  });

  test('scrubs ids in query values', () => {
    expect(
      scrubUrl(
        '/t/3f8a1b2c-1111-4222-8333-444455556666?focus=aaaaaaaa-1111-4222-8333-444455556666',
      ),
    ).toBe('/t/:id?focus=%3Aid');
  });

  test('redacts invite tokens in the path', () => {
    expect(scrubUrl('/join/Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MA')).toBe('/join/:token');
  });

  test('keeps ordinary paths intact', () => {
    expect(scrubUrl('/settings')).toBe('/settings');
  });
});

describe('transport', () => {
  test('posts a JSON array to /api/{org}/{stream}/_json with basic auth', async () => {
    captured.length = 0;
    const t = transport();
    t.enqueue({ level: 'info', message: 'hello' });
    await t.flush();

    expect(captured).toHaveLength(1);
    const [request] = captured;
    expect(request?.path).toBe('/api/default/relatree_logs/_json');
    expect(request?.contentType).toBe('application/json');
    expect(request?.authorization).toBe(`Basic ${btoa('ingest@k79.quest:test-token')}`);
    expect(Array.isArray(request?.body)).toBe(true);
    expect(request?.body).toEqual([{ level: 'info', message: 'hello' }]);
  });

  test('batches multiple records into one request', async () => {
    captured.length = 0;
    const t = transport();
    for (let i = 0; i < 5; i += 1) t.enqueue({ i });
    await t.flush();

    expect(captured).toHaveLength(1);
    expect(captured[0]?.body).toHaveLength(5);
  });

  test('flushes automatically once batchSize is reached', async () => {
    captured.length = 0;
    const t = transport({ batchSize: 3, flushIntervalMs: 60_000 });
    for (let i = 0; i < 3; i += 1) t.enqueue({ i });
    await t.close();

    expect(captured).toHaveLength(1);
    expect(captured[0]?.body).toHaveLength(3);
  });

  test('swallows ingest failures rather than propagating them', async () => {
    captured.length = 0;
    failNext = true;
    const errors: unknown[] = [];
    const t = transport({ onError: (error) => errors.push(error) });
    t.enqueue({ level: 'error', message: 'x' });

    await expect(t.flush()).resolves.toBeUndefined();
    expect(errors).toHaveLength(1);
    expect(String(errors[0])).toContain('HTTP 500');
  });

  test('swallows an unreachable endpoint', async () => {
    const errors: unknown[] = [];
    const t = new OpenObserveTransport({
      endpoint: 'http://127.0.0.1:1',
      organization: 'default',
      stream: 's',
      authorization: 'Basic dTpw',
      timeoutMs: 500,
      onError: (error) => errors.push(error),
    });
    t.enqueue({ message: 'x' });
    await expect(t.flush()).resolves.toBeUndefined();
    expect(errors).toHaveLength(1);
  });

  test('accepts a bare base64 token and adds the Basic scheme', async () => {
    captured.length = 0;
    const t = transport({ authorization: btoa('user:pass') });
    t.enqueue({ message: 'x' });
    await t.flush();
    expect(captured[0]?.authorization).toBe(`Basic ${btoa('user:pass')}`);
  });

  test('passes a pre-formed header through unchanged', async () => {
    captured.length = 0;
    const t = transport({ authorization: '  Basic abc123  ' });
    t.enqueue({ message: 'x' });
    await t.flush();
    expect(captured[0]?.authorization).toBe('Basic abc123');
  });

  test('bounds the buffer and reports what it dropped', () => {
    const t = transport({ maxBufferSize: 3, batchSize: 1_000, flushIntervalMs: 60_000 });
    for (let i = 0; i < 10; i += 1) t.enqueue({ i });
    expect(t.pendingCount).toBe(3);
    expect(t.droppedCount).toBe(7);
  });
});

describe('logger', () => {
  test('emits _timestamp, level, service metadata and redacted fields', async () => {
    captured.length = 0;
    const t = transport();
    const log = new Logger(
      {
        level: 'info',
        service: 'relatree-web',
        env: 'test',
        version: '0.0.1',
        transport: t,
        console: false,
        sanitize: { redactKeys: true },
      },
      { requestId: 'req-1' },
    );

    log.info('person viewed', { email: 'a@b.com', treeId: 'demo' });
    await t.flush();

    const body = captured[0]?.body as Record<string, unknown>[];
    const record = body[0];
    expect(record?.level).toBe('info');
    expect(record?.message).toBe('person viewed');
    expect(record?.service).toBe('relatree-web');
    expect(record?.requestId).toBe('req-1');
    expect(record?.email).toBe('[redacted]');
    expect(record?.treeId).toBe('demo');
    expect(typeof record?._timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(String(record?._timestamp)))).toBe(false);
  });

  test('drops records below the configured level', async () => {
    captured.length = 0;
    const t = transport();
    const log = new Logger({
      level: 'warn',
      service: 's',
      env: 'test',
      version: '0',
      transport: t,
      console: false,
    });

    log.debug('no');
    log.info('no');
    log.warn('yes');
    await t.flush();

    expect((captured[0]?.body as unknown[]) ?? []).toHaveLength(1);
  });

  test('child loggers merge bound fields without mutating the parent', async () => {
    captured.length = 0;
    const t = transport();
    const base = new Logger(
      { level: 'info', service: 's', env: 'test', version: '0', transport: t, console: false },
      { a: 1 },
    );
    base.child({ b: 2 }).info('x');
    base.info('y');
    await t.flush();

    const body = captured[0]?.body as Record<string, unknown>[];
    expect(body[0]?.b).toBe(2);
    expect(body[1]?.b).toBeUndefined();
    expect(body[1]?.a).toBe(1);
  });

  test('works with no transport at all', () => {
    const log = new Logger({
      level: 'info',
      service: 's',
      env: 'test',
      version: '0',
      console: false,
    });
    expect(() => log.info('local only')).not.toThrow();
  });
});
