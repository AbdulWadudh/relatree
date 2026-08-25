import { beforeEach, describe, expect, test } from 'bun:test';
import { edgeColor } from '@/lib/canvas/edge-palette';
import {
  overrideCustomProperties,
  type PaletteStore,
  readOverrides,
  resolveColor,
  STORAGE_KEY,
  withOverride,
  withoutOverride,
  writeOverrides,
} from '@/lib/canvas/palette-storage';

/** A `Storage` stand-in. The module takes its store as an argument precisely so this works. */
class MemoryStore implements PaletteStore {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  seed(raw: string) {
    this.data.set(STORAGE_KEY, raw);
  }
}

/** Storage disabled entirely: every access throws, as it does with cookies blocked. */
const HOSTILE_STORE: PaletteStore = {
  getItem() {
    throw new Error('access denied');
  },
  setItem() {
    throw new Error('quota exceeded');
  },
  removeItem() {
    throw new Error('access denied');
  },
};

let store: MemoryStore;
beforeEach(() => {
  store = new MemoryStore();
});

describe('a round trip', () => {
  test('what is written is what comes back', () => {
    const overrides = withOverride(new Map(), 'parentage:adoptive', '#ff8800');
    writeOverrides(store, overrides);
    expect(readOverrides(store)).toEqual(new Map([['parentage:adoptive', '#ff8800']]));
  });

  test('an oklch default survives a round trip, so a stored value can hold one', () => {
    const generated = edgeColor('partnership:marriage', 'dark');
    writeOverrides(store, withOverride(new Map(), 'partnership:marriage', generated));
    expect(readOverrides(store).get('partnership:marriage')).toBe(generated);
  });

  test('the key is versioned and the payload records its version', () => {
    writeOverrides(store, withOverride(new Map(), 'parentage:step', '#123456'));
    const raw = store.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(STORAGE_KEY).toBe('RELATREE_PALETTE_V1');
    expect(JSON.parse(raw ?? '{}')).toEqual({
      version: 1,
      colors: { 'parentage:step': '#123456' },
    });
  });

  test('clearing every override removes the key rather than storing an empty object', () => {
    writeOverrides(store, withOverride(new Map(), 'parentage:step', '#123456'));
    writeOverrides(store, new Map());
    expect(store.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('corrupt or unexpected data falls back to defaults without throwing', () => {
  const CORRUPT: readonly [string, string][] = [
    ['not JSON at all', 'ʕ•ᴥ•ʔ not json {{{'],
    ['truncated JSON', '{"version":1,"colors":{"parentage:step":'],
    ['a JSON array', '[1,2,3]'],
    ['a bare string', '"#ff0000"'],
    ['null', 'null'],
    ['the wrong version', '{"version":9,"colors":{"parentage:step":"#fff"}}'],
    ['no version', '{"colors":{"parentage:step":"#fff"}}'],
    ['colors not an object', '{"version":1,"colors":"#fff"}'],
    ['a non-string colour', '{"version":1,"colors":{"parentage:step":123}}'],
    ['a nested object as a colour', '{"version":1,"colors":{"parentage:step":{"h":1}}}'],
    ['an empty string', ''],
    [
      'a colour past the length bound',
      `{"version":1,"colors":{"parentage:step":"${'#'.repeat(80)}"}}`,
    ],
    [
      'a colour carrying a CSS escape',
      '{"version":1,"colors":{"parentage:step":"red;background:url(x)"}}',
    ],
  ];

  for (const [name, raw] of CORRUPT) {
    test(name, () => {
      store.seed(raw);
      expect(() => readOverrides(store)).not.toThrow();
      expect(readOverrides(store).size).toBe(0);
    });
  }

  test('a relation kind that no longer exists is dropped, not crashed on', () => {
    store.seed(
      JSON.stringify({
        version: 1,
        colors: {
          'parentage:biological': '#111111',
          'parentage:telepathic': '#222222',
          biological: '#333333',
          '': '#444444',
        },
      }),
    );
    expect(readOverrides(store)).toEqual(new Map([['parentage:biological', '#111111']]));
  });

  test('one bad entry does not discard the good ones alongside it', () => {
    store.seed(
      JSON.stringify({
        version: 1,
        colors: { 'parentage:foster': '#abcdef', 'not-a-kind': '#000000' },
      }),
    );
    expect(readOverrides(store)).toEqual(new Map([['parentage:foster', '#abcdef']]));
  });
});

describe('an unavailable store is not an error', () => {
  test('reading without a store yields no overrides', () => {
    expect(readOverrides(undefined).size).toBe(0);
  });

  test('writing without a store is a no-op', () => {
    expect(() => writeOverrides(undefined, new Map())).not.toThrow();
  });

  test('a store that throws on every access is survived', () => {
    expect(readOverrides(HOSTILE_STORE).size).toBe(0);
    expect(() =>
      writeOverrides(HOSTILE_STORE, withOverride(new Map(), 'parentage:step', '#fff')),
    ).not.toThrow();
    expect(() => writeOverrides(HOSTILE_STORE, new Map())).not.toThrow();
  });
});

describe('resolution and reset', () => {
  test('an override wins; without one the generated default is used', () => {
    const overrides = withOverride(new Map(), 'parentage:step', '#ff0000');
    expect(resolveColor('parentage:step', 'light', overrides)).toBe('#ff0000');
    expect(resolveColor('parentage:foster', 'light', overrides)).toBe(
      edgeColor('parentage:foster', 'light'),
    );
  });

  test('resetting one relation restores exactly that default', () => {
    let overrides = withOverride(new Map(), 'parentage:step', '#ff0000');
    overrides = withOverride(overrides, 'parentage:foster', '#00ff00');
    overrides = withoutOverride(overrides, 'parentage:step');
    expect(overrides.has('parentage:step')).toBe(false);
    expect(overrides.get('parentage:foster')).toBe('#00ff00');
    expect(resolveColor('parentage:step', 'dark', overrides)).toBe(
      edgeColor('parentage:step', 'dark'),
    );
  });

  test('the helpers never mutate the map they were given', () => {
    const original = withOverride(new Map(), 'parentage:step', '#ff0000');
    withOverride(original, 'parentage:foster', '#00ff00');
    withoutOverride(original, 'parentage:step');
    expect(original).toEqual(new Map([['parentage:step', '#ff0000']]));
  });
});

describe('custom properties applied after mount', () => {
  test('only overridden kinds are listed, so the common case touches no styles', () => {
    expect(overrideCustomProperties(new Map()).size).toBe(0);
    const overrides = withOverride(new Map(), 'partnership:engagement', '#abcdef');
    expect(overrideCustomProperties(overrides)).toEqual(
      new Map([['--edge-partnership-engagement', '#abcdef']]),
    );
  });

  test('property names match the ones the server declared', () => {
    const overrides = withOverride(new Map(), 'partnership:civil_union', '#abcdef');
    expect([...overrideCustomProperties(overrides).keys()]).toEqual([
      '--edge-partnership-civil_union',
    ]);
  });
});
