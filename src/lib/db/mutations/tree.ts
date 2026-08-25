import type { Client } from 'gel';
import { randomToken } from '@/lib/auth/tokens';
import type { MutationResult } from './types';
import { failed, succeeded } from './types';

/**
 * Tree creation.
 *
 * The owner is never passed in: it is read from `global current_user_id` on the scoped client,
 * so a caller cannot create a tree owned by somebody else even by accident. `Tree.editors`
 * unions the owner in as a computed, which is why no `TreeMembership` row is inserted here
 * (SCHEMA.md §6.3).
 */

export interface TreeSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly visibility: string;
}

const SLUG_SHAPE = /^[a-z0-9][a-z0-9-]{2,63}$/;
const SLUG_MAX = 48;

/** Mirrors the `regexp` constraint on `Tree.slug`; a rejected slug is a 400, not a 500. */
export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX);
  /*
   * `Tree.slug` is globally exclusive, so two families both called "Sharma" would collide.
   * A random suffix is appended rather than a counter, which would need a read-then-write and
   * would still race.
   */
  const suffix = randomToken(4)
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, '');
  const candidate = base.length >= 3 ? `${base}-${suffix}` : `tree-${suffix}`;
  return candidate.slice(0, 64);
}

export async function createTree(
  client: Client,
  input: { readonly name: string; readonly description?: string },
): Promise<MutationResult<TreeSummary>> {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 160) {
    return failed({
      kind: 'invalid_input',
      field: 'name',
      message: 'Give the tree a name of up to 160 characters.',
    });
  }

  const slug = slugify(name);
  if (!SLUG_SHAPE.test(slug)) {
    return failed({ kind: 'invalid_input', field: 'name', message: 'Use letters or numbers.' });
  }

  try {
    const row = await client.querySingle<TreeSummary>(
      `select (
         insert Tree {
           name := <str>$name,
           slug := <str>$slug,
           owner := assert_exists((select User filter .id = global current_user_id)),
           description := <optional str>$description
         }
       ) { id, name, slug, visibility }`,
      { name, slug, description: input.description?.trim() ?? null },
    );
    return row === null ? failed({ kind: 'not_authorised' }) : succeeded(row);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Tree insert failed.';
    // `assert_exists` on an absent global is how an unauthenticated write surfaces here.
    if (detail.includes('assert_exists')) return failed({ kind: 'not_authorised' });
    if (detail.includes('violates exclusivity')) {
      return failed({ kind: 'conflict', detail: 'That name is already taken. Try another.' });
    }
    return failed({ kind: 'internal', detail });
  }
}
