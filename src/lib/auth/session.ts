import { config } from '@/configs';
import { privilegedClient } from '@/lib/db/scoped';
import { randomToken, sha256Hex } from './tokens';
import type { AuthResult, IssuedSession, SessionUser } from './types';
import { fail, ok } from './types';

/**
 * Session issue, resolve and revoke.
 *
 * Every query here runs on the globals-free client, because `Session` and `User` carry no
 * access policies by design — the session is what *establishes* the identity a policy would
 * need. See SCHEMA.md §6.2.
 */

interface SessionRow {
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly display_name: string;
    readonly locale: string;
    readonly is_admin: boolean;
  };
}

function toSessionUser(row: SessionRow): SessionUser {
  return {
    id: row.user.id,
    email: row.user.email,
    displayName: row.user.display_name,
    locale: row.user.locale,
    isAdmin: row.user.is_admin,
  };
}

export async function issueSession(
  userId: string,
  meta: { readonly ip?: string; readonly userAgent?: string } = {},
): Promise<AuthResult<IssuedSession>> {
  const client = privilegedClient();
  if (client === null) return fail({ kind: 'database_unconfigured' });

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + config.session.ttlSeconds * 1_000);

  try {
    await client.query(
      `insert Session {
         token_hash := <str>$token_hash,
         user := (select User filter .id = <uuid>$user_id),
         expires_at := <datetime>$expires_at,
         ip := <optional str>$ip,
         user_agent := <optional str>$user_agent
       }`,
      {
        token_hash: tokenHash,
        user_id: userId,
        expires_at: expiresAt,
        ip: meta.ip ?? null,
        user_agent: meta.userAgent ?? null,
      },
    );
  } catch (error) {
    return fail({
      kind: 'internal',
      detail: error instanceof Error ? error.message : 'Session insert failed.',
    });
  }

  return ok({ token, expiresAt });
}

/**
 * Resolves a cookie value to a user, or null.
 *
 * Expiry is filtered in the query rather than compared in TypeScript so that a clock skew
 * between the app and the database cannot extend a session past its recorded life.
 */
export async function resolveSession(token: string): Promise<SessionUser | null> {
  const client = privilegedClient();
  if (client === null || token.length === 0) return null;

  const tokenHash = await sha256Hex(token);
  const row = await client.querySingle<SessionRow>(
    `select Session {
       user: { id, email, display_name, locale, is_admin }
     }
     filter .token_hash = <str>$token_hash and .expires_at > datetime_of_statement()
     limit 1`,
    { token_hash: tokenHash },
  );
  return row === null ? null : toSessionUser(row);
}

export async function revokeSession(token: string): Promise<void> {
  const client = privilegedClient();
  if (client === null || token.length === 0) return;
  const tokenHash = await sha256Hex(token);
  await client.query(`delete Session filter .token_hash = <str>$token_hash`, {
    token_hash: tokenHash,
  });
}

/** Housekeeping for the `(.expires_at)` index declared in SCHEMA.md §5. */
export async function sweepExpiredSessions(): Promise<number> {
  const client = privilegedClient();
  if (client === null) return 0;
  const deleted = await client.query(
    `delete Session filter .expires_at <= datetime_of_statement()`,
  );
  return deleted.length;
}
