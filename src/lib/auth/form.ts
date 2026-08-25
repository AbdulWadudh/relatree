/**
 * Reading fields out of a posted form.
 *
 * `parseBody` yields `string | File` per key, and a `File` where a string was expected is a
 * malformed request rather than a value to coerce — so it reads as absent.
 */
export function field(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  return typeof value === 'string' ? value : '';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Shape only. Deliverability is not checked here and cannot be: the authoritative test for
 * whether an address exists is sending to it, which this deployment does not do.
 */
export function looksLikeEmail(value: string): boolean {
  return value.length <= 320 && EMAIL_PATTERN.test(value);
}
