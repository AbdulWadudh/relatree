import { privilegedClient } from '@/lib/db/scoped';
import { hashPassword, validatePassword, verifyPassword } from './password';
import type { AuthResult, SessionUser } from './types';
import { fail, ok } from './types';

/**
 * Account lookup and creation. Globals-free client throughout — see `session.ts` for why.
 */

interface UserRow {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly locale: string;
  readonly is_admin: boolean;
}

interface CredentialRow extends UserRow {
  readonly password_hash: string | null;
}

const USER_SHAPE = '{ id, email, display_name, locale, is_admin }';

function toSessionUser(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    locale: row.locale,
    isAdmin: row.is_admin,
  };
}

/** Addresses are compared and stored lowercased; `User.email` is `exclusive`. */
export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function createUserWithPassword(input: {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
  readonly locale: string;
}): Promise<AuthResult<SessionUser>> {
  const client = privilegedClient();
  if (client === null) return fail({ kind: 'database_unconfigured' });

  const checked = validatePassword(input.password);
  if (!checked.ok) return fail(checked.error);

  const email = normaliseEmail(input.email);
  const passwordHash = await hashPassword(input.password);

  /*
   * `unless conflict` rather than a select-then-insert: two simultaneous sign-ups for the same
   * address would both pass a prior existence check and one would then throw a constraint
   * error from inside the insert. This resolves the race in the database, where it belongs.
   */
  const row = await client.querySingle<UserRow>(
    `select (
       insert User {
         email := <str>$email,
         password_hash := <str>$password_hash,
         display_name := <str>$display_name,
         locale := <str>$locale
       } unless conflict on .email
     ) ${USER_SHAPE}`,
    {
      email,
      password_hash: passwordHash,
      display_name: input.displayName.trim(),
      locale: input.locale,
    },
  );

  return row === null ? fail({ kind: 'email_taken' }) : ok(toSessionUser(row));
}

export async function authenticateWithPassword(
  rawEmail: string,
  password: string,
): Promise<AuthResult<SessionUser>> {
  const client = privilegedClient();
  if (client === null) return fail({ kind: 'database_unconfigured' });

  const email = normaliseEmail(rawEmail);
  const row = await client.querySingle<CredentialRow>(
    `select User { id, email, display_name, locale, is_admin, password_hash }
     filter .email = <str>$email
     limit 1`,
    { email },
  );

  /*
   * The hash comparison runs even when no row was found, so a registered address and an
   * unregistered one take comparable time. Skipping it turns the sign-in form into an
   * account-enumeration oracle.
   */
  const matches = await verifyPassword(password, row?.password_hash);
  if (row === null || !matches) return fail({ kind: 'invalid_credentials' });

  return ok(toSessionUser(row));
}
