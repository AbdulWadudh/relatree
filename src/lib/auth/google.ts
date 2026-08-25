import { config } from '@/configs';
import type { ProviderProfile } from './identities';
import { randomToken, sha256Base64Url } from './tokens';
import type { AuthResult } from './types';
import { fail, ok } from './types';

/**
 * Google's authorization-code flow, written against `fetch` and Web Crypto.
 *
 * No SDK: the flow is two HTTP calls and a redirect, and the ID token is never parsed here.
 * The profile comes from the userinfo endpoint, reached with an access token that Google
 * handed us directly over TLS in exchange for a client secret — so its contents are already
 * authenticated and JWKS verification would add a key-rotation dependency for nothing.
 */

export interface AuthorizationRequest {
  readonly url: string;
  readonly state: string;
  readonly codeVerifier: string;
}

/** PKCE. Not strictly required for a confidential client, and cheap insurance against a
 * leaked authorization code being replayed from anywhere but this server. */
const VERIFIER_BYTES = 48;

export async function buildAuthorizationRequest(): Promise<AuthResult<AuthorizationRequest>> {
  const google = config.oauth.google;
  if (!google.configured || google.clientId === undefined) {
    return fail({ kind: 'oauth_unconfigured' });
  }

  const state = randomToken(24);
  const codeVerifier = randomToken(VERIFIER_BYTES);
  const codeChallenge = await sha256Base64Url(codeVerifier);

  const params = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: google.redirectUri,
    response_type: 'code',
    scope: google.scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    // No refresh token is wanted: this is sign-in, not delegated access to a Google API.
    access_type: 'online',
    prompt: 'select_account',
  });

  return ok({ url: `${google.authorizeUrl}?${params.toString()}`, state, codeVerifier });
}

interface TokenResponse {
  readonly access_token: string;
}

function isTokenResponse(value: unknown): value is TokenResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record: Record<string, unknown> = { ...value };
  return typeof record.access_token === 'string';
}

interface UserInfoResponse {
  readonly sub: string;
  readonly email: string;
  readonly email_verified?: boolean;
  readonly name?: string;
}

function isUserInfo(value: unknown): value is UserInfoResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record: Record<string, unknown> = { ...value };
  return typeof record.sub === 'string' && typeof record.email === 'string';
}

/** Exchanges the one-time code for an access token, then reads the profile. */
export async function fetchProviderProfile(
  code: string,
  codeVerifier: string,
): Promise<AuthResult<ProviderProfile>> {
  const google = config.oauth.google;
  if (
    !google.configured ||
    google.clientId === undefined ||
    google.clientSecret === undefined
  ) {
    return fail({ kind: 'oauth_unconfigured' });
  }

  const tokenResponse = await fetch(google.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: google.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    }),
  });

  if (!tokenResponse.ok) {
    /*
     * Google's error body names the misconfiguration precisely — `redirect_uri_mismatch` is
     * the one that bites — so it is worth carrying inward. `messageFor` never shows it.
     */
    const detail = await tokenResponse.text();
    return fail({ kind: 'oauth_exchange_failed', detail: detail.slice(0, 300) });
  }

  const tokenBody: unknown = await tokenResponse.json();
  if (!isTokenResponse(tokenBody)) {
    return fail({
      kind: 'oauth_exchange_failed',
      detail: 'Token response had no access_token.',
    });
  }

  const infoResponse = await fetch(google.userInfoUrl, {
    headers: { authorization: `Bearer ${tokenBody.access_token}` },
  });
  if (!infoResponse.ok) {
    return fail({ kind: 'oauth_exchange_failed', detail: `userinfo ${infoResponse.status}` });
  }

  const infoBody: unknown = await infoResponse.json();
  if (!isUserInfo(infoBody)) {
    return fail({ kind: 'oauth_exchange_failed', detail: 'Profile was missing sub or email.' });
  }

  return ok({
    provider: 'google',
    subject: infoBody.sub,
    email: infoBody.email,
    emailVerified: infoBody.email_verified === true,
    displayName: infoBody.name ?? infoBody.email,
  });
}
