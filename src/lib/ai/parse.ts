/**
 * Narrowing helpers for provider JSON. Provider payloads are `unknown` until proven
 * otherwise — a shape change upstream should drop one model from the catalog, never throw
 * halfway through normalising 400 of them.
 */

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/** Providers publish numeric fields as strings often enough to be worth handling here. */
export function asLooseNumber(value: unknown): number | null {
  const direct = asNumber(value);
  if (direct !== null) return direct;
  const text = asString(value);
  if (text === null || text.trim().length === 0) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export function asStringArray(value: unknown): readonly string[] {
  const out: string[] = [];
  for (const entry of asArray(value)) {
    const text = asString(entry);
    if (text !== null) out.push(text);
  }
  return out;
}
