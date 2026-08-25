import { fetchGeminiModels } from './providers/gemini';
import { fetchOpenRouterModels } from './providers/openrouter';
import type { AiProvider, CatalogModel, ModelCatalog } from './types';

export interface CatalogOptions {
  readonly apiKey?: string;
  readonly signal?: AbortSignal;
  /** Bypass the cache after a user saves a new key. */
  readonly refresh?: boolean;
  readonly ttlMs?: number;
}

const DEFAULT_TTL_MS = 15 * 60 * 1000;

interface CacheEntry {
  readonly catalog: ModelCatalog;
  readonly expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
/** Collapses concurrent misses for the same key into one upstream request. */
const inFlight = new Map<string, Promise<ModelCatalog>>();

export async function loadCatalog(
  provider: AiProvider,
  options: CatalogOptions = {},
): Promise<ModelCatalog> {
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  const key = await cacheKey(provider, options.apiKey);

  if (options.refresh !== true) {
    const hit = cache.get(key);
    if (hit !== undefined && hit.expiresAt > Date.now()) return hit.catalog;
    const pending = inFlight.get(key);
    if (pending !== undefined) return pending;
  }

  const request = fetchCatalog(provider, options)
    .then((catalog) => {
      cache.set(key, { catalog, expiresAt: Date.now() + ttl });
      return catalog;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

async function fetchCatalog(
  provider: AiProvider,
  options: CatalogOptions,
): Promise<ModelCatalog> {
  const models = await fetchProviderModels(provider, options);
  return { provider, fetchedAt: Date.now(), models };
}

function fetchProviderModels(
  provider: AiProvider,
  options: CatalogOptions,
): Promise<readonly CatalogModel[]> {
  switch (provider) {
    case 'openrouter':
      return fetchOpenRouterModels(options.apiKey, options.signal);
    case 'gemini':
      return fetchGeminiModels(options.apiKey ?? '', options.signal);
  }
}

/**
 * Gemini's catalog is scoped to the key that requested it, so the cache is partitioned by a
 * key fingerprint. Two users' keys must never share a cache entry.
 */
async function cacheKey(provider: AiProvider, apiKey?: string): Promise<string> {
  if (apiKey === undefined || apiKey.length === 0) return `${provider}:anonymous`;
  return `${provider}:${await fingerprint(apiKey)}`;
}

export async function fingerprint(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest).slice(0, 8))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Test seam and post-logout hygiene. */
export function clearCatalogCache(): void {
  cache.clear();
  inFlight.clear();
}
