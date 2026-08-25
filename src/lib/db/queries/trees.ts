import type { Client } from 'gel';

/**
 * Tree listing for the signed-in user.
 *
 * No `filter .owner = ...` anywhere: `Tree`'s access policies already restrict the visible set
 * to trees the current user owns or is a member of (SCHEMA.md §6.3), and re-stating that in
 * the query would create a second, divergent definition of who may see what.
 */

export interface TreeListing {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly visibility: string;
  readonly person_count: number;
  readonly is_owner: boolean;
  readonly updated_at: Date;
}

export async function listTrees(client: Client): Promise<readonly TreeListing[]> {
  return client.query<TreeListing>(
    `select Tree {
       id,
       name,
       slug,
       visibility,
       person_count := count(.<tree[is Person]),
       is_owner := (.owner.id ?= global current_user_id),
       updated_at
     }
     order by .updated_at desc`,
  );
}

export interface TreeDetail extends TreeListing {
  readonly description: string | null;
}

export async function findTree(client: Client, treeId: string): Promise<TreeDetail | null> {
  return client.querySingle<TreeDetail>(
    `select Tree {
       id,
       name,
       slug,
       visibility,
       description,
       person_count := count(.<tree[is Person]),
       is_owner := (.owner.id ?= global current_user_id),
       updated_at
     }
     filter .id = <uuid>$tree_id`,
    { tree_id: treeId },
  );
}

export interface PersonListing {
  readonly id: string;
  readonly display_name: string;
  readonly given_name: string;
  readonly family_name: string | null;
  readonly sex: string;
  readonly birth_date: Date | null;
  readonly birth_place: string | null;
  readonly is_deceased: boolean;
}

/** Everyone in a tree, for the Phase 1 list. Phase 2 replaces this with `fetchNeighbourhood`. */
export async function listPeople(
  client: Client,
  treeId: string,
): Promise<readonly PersonListing[]> {
  return client.query<PersonListing>(
    `select Person {
       id,
       display_name,
       given_name,
       family_name,
       sex,
       birth_date,
       birth_place,
       is_deceased
     }
     filter .tree.id = <uuid>$tree_id
     order by .birth_date empty last then .given_name`,
    { tree_id: treeId },
  );
}
