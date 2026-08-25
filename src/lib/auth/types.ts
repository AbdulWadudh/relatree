/** The subset of `User` that rides on the request. Never carries the password hash. */
export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly locale: string;
  readonly isAdmin: boolean;
}

export interface IssuedSession {
  /** The raw token. Goes in the cookie and is never stored — only its SHA-256 hash is. */
  readonly token: string;
  readonly expiresAt: Date;
}

/**
 * Every way authentication can fail, as a value.
 *
 * Deliberately coarse at the boundary: `invalid_credentials` covers both "no such email" and
 * "wrong password", because distinguishing them tells an attacker which addresses are
 * registered. The finer detail is logged, not returned.
 */
export type AuthFailure =
  | { readonly kind: 'database_unconfigured' }
  | { readonly kind: 'invalid_credentials' }
  | { readonly kind: 'email_taken' }
  | { readonly kind: 'invalid_input'; readonly field: string; readonly message: string }
  | { readonly kind: 'oauth_unconfigured' }
  | { readonly kind: 'oauth_denied'; readonly detail: string }
  | { readonly kind: 'oauth_state_mismatch' }
  | { readonly kind: 'oauth_email_unverified' }
  | { readonly kind: 'oauth_exchange_failed'; readonly detail: string }
  | { readonly kind: 'internal'; readonly detail: string };

export type AuthResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AuthFailure };

export function ok<T>(value: T): AuthResult<T> {
  return { ok: true, value };
}

export function fail<T>(error: AuthFailure): AuthResult<T> {
  return { ok: false, error };
}

export type AuthFailureKind = AuthFailure['kind'];

/**
 * Safe to render. Never leaks which half of a credential pair was wrong.
 *
 * Takes a bare kind rather than the failure object because failures cross back to the browser
 * as a query parameter after a redirect, where only the kind survives.
 */
export function messageForKind(kind: string): string {
  switch (kind) {
    case 'database_unconfigured':
      return 'The database is not configured. Sign-in is unavailable.';
    case 'invalid_credentials':
      return 'That email and password do not match.';
    case 'email_taken':
      return 'An account already exists for that email.';
    case 'oauth_unconfigured':
      return 'Google sign-in is not configured on this deployment.';
    case 'oauth_denied':
      return 'Google sign-in was cancelled.';
    case 'oauth_state_mismatch':
      return 'That sign-in link has expired. Please try again.';
    case 'oauth_email_unverified':
      return 'Google has not verified that address, so it cannot be linked to an account.';
    case 'oauth_exchange_failed':
      return 'Google sign-in could not be completed. Please try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

export function messageFor(error: AuthFailure): string {
  return error.kind === 'invalid_input' ? error.message : messageForKind(error.kind);
}
