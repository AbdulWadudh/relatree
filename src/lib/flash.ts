/**
 * One-shot messages that survive a redirect.
 *
 * Every form in this app posts and redirects (POST/redirect/GET), so the thing worth saying
 * about the write — "Tree created" — happens on a request that is already over by the time
 * the next page renders. The message therefore travels in the query string and is turned into
 * a toast on arrival, then stripped from the URL so a refresh or a shared link does not
 * replay it.
 *
 * Deliberately a closed set of codes rather than free text: a message assembled from the
 * query string is a message an attacker can write, and a toast is a trusted-looking surface.
 */
export const FLASH_PARAM = 'flash';

export type FlashTone = 'success' | 'info' | 'warning' | 'error';

interface FlashDefinition {
  readonly tone: FlashTone;
  readonly title: string;
  readonly description?: string;
}

export const FLASH_MESSAGES = {
  tree_created: {
    tone: 'success',
    title: 'Tree created',
    description: 'Add the first person to start the graph.',
  },
  person_added: {
    tone: 'success',
    title: 'Person added',
    description: 'They are now part of this tree.',
  },
  person_warning: {
    tone: 'warning',
    title: 'Person added, with a caution',
    description: 'Some dates look inconsistent. Open the record to check them.',
  },
  signed_in: { tone: 'success', title: 'Signed in' },
  signed_out: { tone: 'info', title: 'Signed out' },
  account_created: {
    tone: 'success',
    title: 'Account created',
    description: 'Welcome to Relatree.',
  },
  google_linked: {
    tone: 'success',
    title: 'Google account linked',
    description: 'You can now sign in either way.',
  },
} as const satisfies Record<string, FlashDefinition>;

export type FlashCode = keyof typeof FLASH_MESSAGES;

export function isFlashCode(value: string): value is FlashCode {
  return Object.hasOwn(FLASH_MESSAGES, value);
}

export function flashFor(code: string): FlashDefinition | null {
  return isFlashCode(code) ? FLASH_MESSAGES[code] : null;
}

/** Appends a flash code to a same-origin path. The path is assumed already validated. */
export function withFlash(path: string, code: FlashCode): string {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}${FLASH_PARAM}=${code}`;
}
