import { describe, expect, test } from 'bun:test';
import { clearCatalogCache, loadCatalog } from '@/lib/ai/catalog';
import { assertSupports, maskKey } from '@/lib/ai/credentials';
import { inferGeminiCapabilities, normalizeGeminiModel } from '@/lib/ai/providers/gemini';
import { normalizeOpenRouterModel } from '@/lib/ai/providers/openrouter';
import { searchModels } from '@/lib/ai/search';
import type { CatalogModel } from '@/lib/ai/types';
import { AiProviderError } from '@/lib/ai/types';
import { generateVaultKey, seal, unseal, VaultError } from '@/lib/vault/seal';

const OPENROUTER_RAW = {
  id: 'dots-studio/dots-3-note-preview:free',
  name: 'Dots Studio: Dots3-Note Preview (free)',
  description: 'A preview model.',
  created: 1_787_336_476,
  context_length: 512_000,
  architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
  pricing: { prompt: '0', completion: '0' },
  top_provider: { context_length: 512_000, max_completion_tokens: 512_000 },
  supported_parameters: ['response_format', 'structured_outputs', 'tools', 'temperature'],
};

function model(overrides: Partial<CatalogModel> = {}): CatalogModel {
  return {
    provider: 'openrouter',
    id: 'vendor/base',
    name: 'Base',
    description: '',
    contextLength: 8_000,
    maxOutputTokens: null,
    capabilities: [],
    pricing: null,
    isFree: false,
    createdAt: null,
    ...overrides,
  };
}

describe('openrouter normalisation', () => {
  test('maps modalities and parameters onto capabilities', () => {
    const parsed = normalizeOpenRouterModel(OPENROUTER_RAW);
    expect(parsed?.capabilities).toEqual(['vision', 'structured', 'tools']);
    expect(parsed?.contextLength).toBe(512_000);
    expect(parsed?.isFree).toBe(true);
    expect(parsed?.createdAt).toBe(1_787_336_476_000);
  });

  test('converts per-token pricing to per-million', () => {
    const parsed = normalizeOpenRouterModel({
      ...OPENROUTER_RAW,
      pricing: { prompt: '0.000003', completion: '0.000015' },
    });
    expect(parsed?.pricing?.inputPerMillion).toBeCloseTo(3, 6);
    expect(parsed?.pricing?.outputPerMillion).toBeCloseTo(15, 6);
    expect(parsed?.isFree).toBe(false);
  });

  test('drops entries without an id instead of throwing', () => {
    expect(normalizeOpenRouterModel({ name: 'no id' })).toBeNull();
    expect(normalizeOpenRouterModel(null)).toBeNull();
    expect(normalizeOpenRouterModel('nonsense')).toBeNull();
  });
});

describe('gemini normalisation', () => {
  test('strips the models/ prefix and keeps generateContent models', () => {
    const parsed = normalizeGeminiModel({
      name: 'models/gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      inputTokenLimit: 1_048_576,
      outputTokenLimit: 65_536,
      supportedGenerationMethods: ['generateContent', 'countTokens'],
    });
    expect(parsed?.id).toBe('gemini-2.5-flash');
    expect(parsed?.contextLength).toBe(1_048_576);
    expect(parsed?.capabilities).toContain('vision');
    // models.list publishes no pricing, so absence must not read as free.
    expect(parsed?.pricing).toBeNull();
    expect(parsed?.isFree).toBe(false);
  });

  test('excludes embedding models and non-generateContent models', () => {
    expect(
      normalizeGeminiModel({
        name: 'models/text-embedding-004',
        supportedGenerationMethods: ['embedContent'],
      }),
    ).toBeNull();
    expect(
      normalizeGeminiModel({
        name: 'models/gemini-2.5-flash',
        supportedGenerationMethods: ['countTokens'],
      }),
    ).toBeNull();
  });

  test('does not claim vision for unknown families', () => {
    expect(inferGeminiCapabilities('gemma-3-27b-it')).not.toContain('vision');
  });
});

describe('search', () => {
  const models = [
    model({ id: 'google/gemini-2.5-pro', name: 'Gemini 2.5 Pro', capabilities: ['vision'] }),
    model({ id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash', isFree: true }),
    model({ id: 'meta/llama-4', name: 'Llama 4', description: 'A gemini competitor.' }),
  ];

  test('requires every term to match', () => {
    expect(searchModels(models, { text: 'gemini pro' }).map((m) => m.model.id)).toEqual([
      'google/gemini-2.5-pro',
    ]);
  });

  test('ranks id matches above description matches', () => {
    const ids = searchModels(models, { text: 'gemini' }).map((m) => m.model.id);
    expect(ids.indexOf('meta/llama-4')).toBe(ids.length - 1);
  });

  test('filters by capability and free tier', () => {
    expect(searchModels(models, { capabilities: ['vision'] }).map((m) => m.model.id)).toEqual([
      'google/gemini-2.5-pro',
    ]);
    expect(searchModels(models, { freeOnly: true }).map((m) => m.model.id)).toEqual([
      'google/gemini-2.5-flash',
    ]);
  });

  test('an empty query returns everything, deterministically ordered', () => {
    const first = searchModels(models).map((m) => m.model.id);
    const second = searchModels(models).map((m) => m.model.id);
    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
  });
});

describe('vault', () => {
  const key = generateVaultKey();

  test('round-trips a secret', async () => {
    const sealed = await seal('sk-or-v1-secret', key);
    expect(sealed).not.toContain('sk-or-v1-secret');
    expect(await unseal(sealed, key)).toBe('sk-or-v1-secret');
  });

  test('produces a different ciphertext each time', async () => {
    expect(await seal('same', key)).not.toBe(await seal('same', key));
  });

  test('rejects the wrong vault key', async () => {
    const sealed = await seal('secret', key);
    expect(unseal(sealed, generateVaultKey())).rejects.toThrow(VaultError);
  });

  test('rejects a tampered ciphertext', async () => {
    const sealed = await seal('secret', key);
    const tampered = `${sealed.slice(0, -2)}${sealed.endsWith('A=') ? 'B=' : 'A='}`;
    expect(unseal(tampered, key)).rejects.toThrow(VaultError);
  });

  test('rejects a malformed vault key', () => {
    expect(seal('secret', 'not-hex')).rejects.toThrow(VaultError);
    expect(seal('secret', 'abcd')).rejects.toThrow(VaultError);
  });
});

describe('credentials', () => {
  test('masks keys and fully redacts short ones', () => {
    expect(maskKey('sk-or-v1-0123456789abcdef')).toBe('sk-or-••••cdef');
    expect(maskKey('short')).toBe('••••');
  });

  test('assertSupports names every missing capability', () => {
    expect(() => assertSupports(model({ capabilities: ['tools'] }), ['tools'])).not.toThrow();
    expect(() =>
      assertSupports(model({ capabilities: ['tools'] }), ['vision', 'structured']),
    ).toThrow(AiProviderError);
  });
});

describe('catalog (live network)', () => {
  test('loads and normalises the real OpenRouter catalog', async () => {
    clearCatalogCache();
    const catalog = await loadCatalog('openrouter');
    expect(catalog.models.length).toBeGreaterThan(100);

    for (const entry of catalog.models) {
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.provider).toBe('openrouter');
    }

    expect(catalog.models.some((m) => m.isFree)).toBe(true);
    expect(catalog.models.some((m) => m.capabilities.includes('vision'))).toBe(true);
    expect(catalog.models.some((m) => m.capabilities.includes('structured'))).toBe(true);

    const free = searchModels(catalog.models, {
      freeOnly: true,
      capabilities: ['vision', 'structured'],
    });
    expect(free.length).toBeGreaterThan(0);
  }, 30_000);

  test('serves the second call from cache', async () => {
    clearCatalogCache();
    const first = await loadCatalog('openrouter');
    const second = await loadCatalog('openrouter');
    expect(second.fetchedAt).toBe(first.fetchedAt);
  }, 30_000);

  test('rejects a Gemini catalog request with no key', () => {
    clearCatalogCache();
    expect(loadCatalog('gemini')).rejects.toThrow(AiProviderError);
  });
});
