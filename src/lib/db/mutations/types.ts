/**
 * Mutation outcomes as values.
 *
 * Handlers sit on the SSR boundary and must not throw across it (CLAUDE.md code rule 5), so
 * every mutation returns one of these instead. `warnings` rides along with success because the
 * chronology guard is advisory: the write happened *and* there is something to tell the user.
 */
export type MutationFailure =
  | { readonly kind: 'database_unconfigured' }
  | { readonly kind: 'not_authorised' }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'invalid_input'; readonly field: string; readonly message: string }
  | { readonly kind: 'guard_refused'; readonly reason: string }
  | { readonly kind: 'conflict'; readonly detail: string }
  | { readonly kind: 'internal'; readonly detail: string };

export type MutationResult<T> =
  | { readonly ok: true; readonly value: T; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly error: MutationFailure };

export function succeeded<T>(value: T, warnings: readonly string[] = []): MutationResult<T> {
  return { ok: true, value, warnings };
}

export function failed<T>(error: MutationFailure): MutationResult<T> {
  return { ok: false, error };
}

export function mutationMessage(error: MutationFailure): string {
  switch (error.kind) {
    case 'database_unconfigured':
      return 'The database is not configured.';
    case 'not_authorised':
      return 'You do not have permission to change this tree.';
    case 'not_found':
      return 'That record no longer exists.';
    case 'invalid_input':
      return error.message;
    case 'guard_refused':
      return error.reason;
    case 'conflict':
      return error.detail;
    case 'internal':
      return 'Something went wrong. Please try again.';
  }
}

/**
 * An empty result from a policy-guarded write is not "nothing matched" — it is the access
 * policy declining, which the driver reports as an ordinary empty set (SCHEMA.md §6.3).
 * Handlers must therefore treat empty as unauthorised rather than as success with no row.
 */
export function requireRow<T>(row: T | null): MutationResult<T> {
  return row === null ? failed({ kind: 'not_authorised' }) : succeeded(row);
}
