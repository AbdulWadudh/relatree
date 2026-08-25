import type { Client } from 'gel';
import { getClient } from './client';

/**
 * A client bound to one user for the duration of one request.
 *
 * Every access policy in the schema keys off `current_user_id` (SCHEMA.md §6.1), so a query
 * run without it is not "unauthorised" — it returns an empty set. That failure is silent and
 * looks exactly like an empty tree, which is why handlers must never reach for `getClient()`
 * directly.
 *
 * `null` is passed through deliberately rather than skipped: an anonymous request gets a
 * client whose global is explicitly empty, so the public-tree policies evaluate as intended
 * instead of inheriting whoever was scoped last.
 */
export function scopedClient(userId: string | null): Client | null {
  const base = getClient();
  if (base === null) return null;
  return base.withGlobals({ current_user_id: userId });
}

/**
 * The globals-free client, for `lib/auth` only.
 *
 * `User`, `Session`, `OAuthIdentity` and `Invite` carry no access policies because each one is
 * read *before* an identity exists — a policy on them would depend on the very global the
 * query is trying to establish. Nothing in the database enforces that restriction, so it is a
 * review invariant: if you are importing this from outside `lib/auth`, you are bypassing every
 * policy in the schema. See SCHEMA.md §6.2.
 */
export function privilegedClient(): Client | null {
  return getClient();
}
