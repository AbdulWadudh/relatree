import { afterAll, describe, expect, test } from 'bun:test';
import { resolveProviderIdentity } from '@/lib/auth/identities';
import { issueSession, resolveSession, revokeSession } from '@/lib/auth/session';
import { authenticateWithPassword, createUserWithPassword } from '@/lib/auth/users';
import { isConfigured } from '@/lib/db/client';
import { privilegedClient } from '@/lib/db/scoped';

/**
 * Exercises the auth paths that only exist inside the database.
 *
 * Skipped rather than failed when no database is configured: the rest of the suite is pure and
 * must stay runnable without one, and a CI job that has not provisioned Gel should report
 * "not covered", not "broken". Every row it creates is namespaced by a random suffix and
 * removed afterwards.
 */
const live = isConfigured();
const suite = live ? describe : describe.skip;

const stamp = Math.trunc(performance.now() * 1_000).toString(36);
const emailFor = (name: string) => `test-${name}-${stamp}@relatree.invalid`;
const created: string[] = [];

async function track<T extends { readonly id: string }>(value: T): Promise<T> {
  created.push(value.id);
  return value;
}

afterAll(async () => {
  const client = privilegedClient();
  if (client === null || created.length === 0) return;
  await client.query('delete User filter .id in array_unpack(<array<uuid>>$ids)', {
    ids: created,
  });
});

suite('password sign-up and sign-in', () => {
  test('creates an account, then authenticates against it', async () => {
    const email = emailFor('signin');
    const created0 = await createUserWithPassword({
      email,
      password: 'correct-horse-battery',
      displayName: 'Test Person',
      locale: 'en-IN',
    });
    expect(created0.ok).toBe(true);
    if (!created0.ok) return;
    await track(created0.value);

    expect(created0.value.email).toBe(email);
    expect(created0.value.locale).toBe('en-IN');

    const good = await authenticateWithPassword(email, 'correct-horse-battery');
    expect(good.ok).toBe(true);

    const bad = await authenticateWithPassword(email, 'wrong-horse-battery');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.kind).toBe('invalid_credentials');
  });

  test('normalises the address, so case is not a second account', async () => {
    const email = emailFor('case');
    const first = await createUserWithPassword({
      email: email.toUpperCase(),
      password: 'correct-horse-battery',
      displayName: 'Case Test',
      locale: 'en-US',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    await track(first.value);
    expect(first.value.email).toBe(email);

    const duplicate = await createUserWithPassword({
      email,
      password: 'another-password-x',
      displayName: 'Case Test Again',
      locale: 'en-US',
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error.kind).toBe('email_taken');
  });

  test('an unknown address fails the same way a wrong password does', async () => {
    const result = await authenticateWithPassword(emailFor('absent'), 'correct-horse-battery');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_credentials');
  });
});

suite('sessions', () => {
  test('issue, resolve, revoke', async () => {
    const account = await createUserWithPassword({
      email: emailFor('session'),
      password: 'correct-horse-battery',
      displayName: 'Session Test',
      locale: 'en-US',
    });
    expect(account.ok).toBe(true);
    if (!account.ok) return;
    await track(account.value);

    const issued = await issueSession(account.value.id, { userAgent: 'bun-test' });
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;

    const resolved = await resolveSession(issued.value.token);
    expect(resolved?.id).toBe(account.value.id);
    expect(resolved?.email).toBe(account.value.email);

    await revokeSession(issued.value.token);
    expect(await resolveSession(issued.value.token)).toBeNull();
  });

  test('a token that was never issued resolves to nobody', async () => {
    expect(await resolveSession('not-a-real-token')).toBeNull();
    expect(await resolveSession('')).toBeNull();
  });
});

suite('Google identity linking', () => {
  test('creates an account on first sign-in and reuses it on the second', async () => {
    const email = emailFor('google-new');
    const profile = {
      provider: 'google',
      subject: `sub-new-${stamp}`,
      email,
      emailVerified: true,
      displayName: 'Google Person',
    } as const;

    const first = await resolveProviderIdentity(profile);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    await track(first.value);

    const second = await resolveProviderIdentity(profile);
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.value.id).toBe(first.value.id);
  });

  test('links to an existing password account when Google has verified the address', async () => {
    const email = emailFor('google-link');
    const local = await createUserWithPassword({
      email,
      password: 'correct-horse-battery',
      displayName: 'Local Person',
      locale: 'en-US',
    });
    expect(local.ok).toBe(true);
    if (!local.ok) return;
    await track(local.value);

    const linked = await resolveProviderIdentity({
      provider: 'google',
      subject: `sub-link-${stamp}`,
      email,
      emailVerified: true,
      displayName: 'Google Person',
    });
    expect(linked.ok).toBe(true);
    if (linked.ok) expect(linked.value.id).toBe(local.value.id);
  });

  test('refuses to link an unverified address', async () => {
    // Linking on an unverified address is a complete account takeover, not a convenience.
    const email = emailFor('google-unverified');
    const local = await createUserWithPassword({
      email,
      password: 'correct-horse-battery',
      displayName: 'Local Person',
      locale: 'en-US',
    });
    expect(local.ok).toBe(true);
    if (!local.ok) return;
    await track(local.value);

    const attempt = await resolveProviderIdentity({
      provider: 'google',
      subject: `sub-unverified-${stamp}`,
      email,
      emailVerified: false,
      displayName: 'Impostor',
    });
    expect(attempt.ok).toBe(false);
    if (!attempt.ok) expect(attempt.error.kind).toBe('oauth_email_unverified');
  });
});
