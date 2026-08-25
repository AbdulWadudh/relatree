import { privilegedClient } from '@/lib/db/scoped';
import type { AuthResult, SessionUser } from './types';
import { fail, ok } from './types';
import { normaliseEmail } from './users';

/** What a provider asserted about the person signing in. */
export interface ProviderProfile {
  readonly provider: 'google';
  /** The provider's stable subject id. Never the email. */
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string;
}

interface UserRow {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly locale: string;
  readonly is_admin: boolean;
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

/**
 * Resolves a provider profile to an account, creating or linking one as needed.
 *
 * **Linking rule.** An existing password account is only ever linked to a provider identity
 * when the provider states that it has verified the address. Linking on an unverified address
 * lets anyone who can register that address at the provider take over the local account, which
 * is a complete authentication bypass rather than a convenience trade.
 *
 * Once an identity row exists it is matched on `(provider, subject)` alone, so a later email
 * change at the provider follows the same account instead of forking a new one.
 */
export async function resolveProviderIdentity(
  profile: ProviderProfile,
): Promise<AuthResult<SessionUser>> {
  const client = privilegedClient();
  if (client === null) return fail({ kind: 'database_unconfigured' });

  const email = normaliseEmail(profile.email);

  try {
    return await client.transaction(async (tx) => {
      const existing = await tx.querySingle<{ readonly user: UserRow }>(
        `select OAuthIdentity { user: ${USER_SHAPE} }
         filter .provider = <OAuthProvider><str>$provider and .subject = <str>$subject
         limit 1`,
        { provider: profile.provider, subject: profile.subject },
      );

      if (existing !== null) {
        await tx.query(
          `update OAuthIdentity
           filter .provider = <OAuthProvider><str>$provider and .subject = <str>$subject
           set { last_login_at := datetime_of_statement(), email := <str>$email }`,
          { provider: profile.provider, subject: profile.subject, email },
        );
        return ok(toSessionUser(existing.user));
      }

      if (!profile.emailVerified) {
        return fail<SessionUser>({ kind: 'oauth_email_unverified' });
      }

      const linked = await tx.querySingle<UserRow>(
        `select (
           select User filter .email = <str>$email limit 1
         ) ${USER_SHAPE}`,
        { email },
      );

      const user =
        linked ??
        (await tx.querySingle<UserRow>(
          `select (
             insert User {
               email := <str>$email,
               display_name := <str>$display_name,
               locale := <str>$locale,
               email_verified := true
             }
           ) ${USER_SHAPE}`,
          { email, display_name: profile.displayName, locale: 'en-US' },
        ));

      if (user === null) {
        return fail<SessionUser>({
          kind: 'internal',
          detail: 'User row could not be created.',
        });
      }

      // The provider has verified the address, so the local flag can be trusted forward.
      if (linked !== null) {
        await tx.query(`update User filter .id = <uuid>$id set { email_verified := true }`, {
          id: user.id,
        });
      }

      await tx.query(
        `insert OAuthIdentity {
           provider := <OAuthProvider><str>$provider,
           subject := <str>$subject,
           user := (select User filter .id = <uuid>$user_id),
           email := <str>$email,
           last_login_at := datetime_of_statement()
         }`,
        { provider: profile.provider, subject: profile.subject, user_id: user.id, email },
      );

      return ok(toSessionUser(user));
    });
  } catch (error) {
    return fail({
      kind: 'internal',
      detail: error instanceof Error ? error.message : 'Identity resolution failed.',
    });
  }
}
