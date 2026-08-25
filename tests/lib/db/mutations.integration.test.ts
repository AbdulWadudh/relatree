import { afterAll, describe, expect, test } from 'bun:test';
import { createUserWithPassword } from '@/lib/auth/users';
import { isConfigured } from '@/lib/db/client';
import { createPerson, linkParent } from '@/lib/db/mutations/person';
import { createTree } from '@/lib/db/mutations/tree';
import { listPeople, listTrees } from '@/lib/db/queries/trees';
import { privilegedClient, scopedClient } from '@/lib/db/scoped';

/**
 * The Phase 1 exit criterion, exercised end to end below the HTTP layer: a signed-in user
 * creates a tree and adds a person, persisted in Gel, with every access policy live.
 *
 * Skipped without a database, for the reason given in `auth/session.integration.test.ts`.
 */
const suite = isConfigured() ? describe : describe.skip;

const stamp = Math.trunc(performance.now() * 1_000).toString(36);
const userIds: string[] = [];

async function signedInClient(label: string) {
  const account = await createUserWithPassword({
    email: `mut-${label}-${stamp}@relatree.invalid`,
    password: 'correct-horse-battery',
    displayName: `Mutation ${label}`,
    locale: 'en-IN',
  });
  if (!account.ok) throw new Error(`fixture user failed: ${account.error.kind}`);
  userIds.push(account.value.id);
  const client = scopedClient(account.value.id);
  if (client === null) throw new Error('no scoped client');
  return { client, user: account.value };
}

afterAll(async () => {
  const admin = privilegedClient();
  if (admin === null || userIds.length === 0) return;
  // Deleting the user cascades to their owned trees, and a tree cascades to its people.
  await admin.query('delete User filter .id in array_unpack(<array<uuid>>$ids)', {
    ids: userIds,
  });
});

suite('the Phase 1 exit criterion', () => {
  test('a signed-in user creates a tree and adds a person', async () => {
    const { client } = await signedInClient('exit');

    const tree = await createTree(client, { name: 'Sharma family', description: 'Test tree' });
    expect(tree.ok).toBe(true);
    if (!tree.ok) return;
    expect(tree.value.slug).toStartWith('sharma-family-');
    expect(tree.value.visibility).toBe('private');

    const person = await createPerson(client, {
      treeId: tree.value.id,
      givenName: 'Meera',
      familyName: 'Sharma',
      sex: 'female',
      birthDate: '1961-04-02',
      birthPlace: 'Mumbai',
      isDeceased: false,
    });
    expect(person.ok).toBe(true);
    if (!person.ok) return;
    expect(person.value.display_name).toBe('Meera Sharma');

    const listed = await listTrees(client);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.person_count).toBe(1);
    expect(listed[0]?.is_owner).toBe(true);

    const people = await listPeople(client, tree.value.id);
    expect(people.map((row) => row.display_name)).toEqual(['Meera Sharma']);
  });

  test('a person with no family name still gets a display name', async () => {
    const { client } = await signedInClient('oneword');
    const tree = await createTree(client, { name: 'Single name tree' });
    if (!tree.ok) return;
    const person = await createPerson(client, {
      treeId: tree.value.id,
      givenName: 'Kabir',
      sex: 'male',
      isDeceased: false,
    });
    expect(person.ok).toBe(true);
    if (person.ok) expect(person.value.display_name).toBe('Kabir');
  });
});

suite('access policies bound every write', () => {
  test('one user cannot see or write into another user tree', async () => {
    const owner = await signedInClient('owner');
    const stranger = await signedInClient('stranger');

    const tree = await createTree(owner.client, { name: 'Private family' });
    expect(tree.ok).toBe(true);
    if (!tree.ok) return;

    // The stranger's listing is empty, and the policy declines their insert.
    expect(await listTrees(stranger.client)).toHaveLength(0);
    expect(await listPeople(stranger.client, tree.value.id)).toHaveLength(0);

    const intrusion = await createPerson(stranger.client, {
      treeId: tree.value.id,
      givenName: 'Intruder',
      sex: 'unknown',
      isDeceased: false,
    });
    expect(intrusion.ok).toBe(false);
    if (!intrusion.ok) expect(intrusion.error.kind).toBe('not_found');
  });

  test('an anonymous client cannot create a tree', async () => {
    const anonymous = scopedClient(null);
    expect(anonymous).not.toBeNull();
    if (anonymous === null) return;
    const attempt = await createTree(anonymous, { name: 'Anonymous tree' });
    expect(attempt.ok).toBe(false);
    if (!attempt.ok) expect(attempt.error.kind).toBe('not_authorised');
  });
});

suite('guards the schema cannot express', () => {
  test('refuses a person as their own parent', async () => {
    const { client } = await signedInClient('self');
    const tree = await createTree(client, { name: 'Self parent tree' });
    if (!tree.ok) return;
    const person = await createPerson(client, {
      treeId: tree.value.id,
      givenName: 'Solo',
      sex: 'unknown',
      isDeceased: false,
    });
    if (!person.ok) return;

    const attempt = await linkParent(client, {
      childId: person.value.id,
      parentId: person.value.id,
      parentage: 'biological',
    });
    expect(attempt.ok).toBe(false);
    if (!attempt.ok) expect(attempt.error.kind).toBe('guard_refused');
  });

  test('refuses an ancestry cycle at depth', async () => {
    const { client } = await signedInClient('cycle');
    const tree = await createTree(client, { name: 'Cycle tree' });
    if (!tree.ok) return;

    const make = async (name: string) => {
      const result = await createPerson(client, {
        treeId: tree.value.id,
        givenName: name,
        sex: 'unknown',
        isDeceased: false,
      });
      if (!result.ok) throw new Error(`fixture person failed: ${result.error.kind}`);
      return result.value.id;
    };

    const grandparent = await make('Grandparent');
    const parent = await make('Parent');
    const child = await make('Child');

    expect(
      (
        await linkParent(client, {
          childId: parent,
          parentId: grandparent,
          parentage: 'biological',
        })
      ).ok,
    ).toBe(true);
    expect(
      (await linkParent(client, { childId: child, parentId: parent, parentage: 'biological' }))
        .ok,
    ).toBe(true);

    // Closing the loop: the grandparent cannot become their own grandchild's child.
    const cycle = await linkParent(client, {
      childId: grandparent,
      parentId: child,
      parentage: 'biological',
    });
    expect(cycle.ok).toBe(false);
    if (!cycle.ok) expect(cycle.error.kind).toBe('guard_refused');
  });

  test('allows two biological parents and refuses a third', async () => {
    const { client } = await signedInClient('bio');
    const tree = await createTree(client, { name: 'Two parents tree' });
    if (!tree.ok) return;

    const make = async (name: string) => {
      const result = await createPerson(client, {
        treeId: tree.value.id,
        givenName: name,
        sex: 'unknown',
        isDeceased: false,
      });
      if (!result.ok) throw new Error('fixture person failed');
      return result.value.id;
    };

    const child = await make('Child');
    const mother = await make('Mother');
    const father = await make('Father');
    const third = await make('Third');

    expect(
      (await linkParent(client, { childId: child, parentId: mother, parentage: 'biological' }))
        .ok,
    ).toBe(true);
    expect(
      (await linkParent(client, { childId: child, parentId: father, parentage: 'biological' }))
        .ok,
    ).toBe(true);

    const extra = await linkParent(client, {
      childId: child,
      parentId: third,
      parentage: 'biological',
    });
    expect(extra.ok).toBe(false);

    // Other parentage kinds are unbounded by design: a step-parent is not a third biological one.
    const step = await linkParent(client, {
      childId: child,
      parentId: third,
      parentage: 'step',
    });
    expect(step.ok).toBe(true);
  });

  test('a parent born after their child is a warning, not a rejection', async () => {
    const { client } = await signedInClient('chrono');
    const tree = await createTree(client, { name: 'Chronology tree' });
    if (!tree.ok) return;

    const child = await createPerson(client, {
      treeId: tree.value.id,
      givenName: 'Older',
      sex: 'unknown',
      birthDate: '1950-01-01',
      isDeceased: true,
    });
    const parent = await createPerson(client, {
      treeId: tree.value.id,
      givenName: 'Younger',
      sex: 'unknown',
      birthDate: '1980-01-01',
      isDeceased: false,
    });
    if (!child.ok || !parent.ok) return;

    const linked = await linkParent(client, {
      childId: child.value.id,
      parentId: parent.value.id,
      parentage: 'biological',
    });
    // Real genealogies contain bad dates; rejecting them loses the record.
    expect(linked.ok).toBe(true);
    if (linked.ok) expect(linked.warnings).toHaveLength(1);
  });
});
