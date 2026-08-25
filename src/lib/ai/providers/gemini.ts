import { asNumber, asRecord, asString, asStringArray } from '../parse';
import type { AiCapability, CatalogModel } from '../types';
import { AiProviderError } from '../types';

const CATALOG_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

/** Model families that cannot serve `generateContent` usefully for this product. */
const EXCLUDED = /embedding|aqa|imagen|veo|tts|learnlm-.*-embed/i;
/** Families documented to accept image input. */
const VISION_FAMILY = /gemini-(?:1\.5|2\.0|2\.5|3)/i;

/**
 * Unlike OpenRouter, Gemini's catalog requires a key and is scoped to it — two accounts can
 * legitimately see different model lists, so results must never be cached across keys.
 */
export async function fetchGeminiModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<readonly CatalogModel[]> {
  if (apiKey.length === 0) {
    throw new AiProviderError('gemini', 'A Gemini API key is required to list models.');
  }

  const models: CatalogModel[] = [];
  let pageToken: string | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(CATALOG_ENDPOINT);
    url.searchParams.set('pageSize', String(PAGE_SIZE));
    if (pageToken !== null) url.searchParams.set('pageToken', pageToken);

    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'x-goog-api-key': apiKey },
      signal,
    });
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new AiProviderError('gemini', 'That Gemini key was rejected.', response.status);
    }
    if (!response.ok) {
      throw new AiProviderError(
        'gemini',
        `Could not load the Gemini model catalog (HTTP ${response.status}).`,
        response.status,
      );
    }

    const payload = asRecord(await response.json());
    const entries = payload?.models;
    for (const entry of Array.isArray(entries) ? entries : []) {
      const model = normalizeGeminiModel(entry);
      if (model !== null) models.push(model);
    }

    pageToken = payload === null ? null : asString(payload.nextPageToken);
    if (pageToken === null || pageToken.length === 0) break;
  }

  return models;
}

/** Listing models is itself the cheapest authenticated call, so it doubles as verification. */
export async function verifyGeminiKey(apiKey: string, signal?: AbortSignal): Promise<void> {
  await fetchGeminiModels(apiKey, signal);
}

export function normalizeGeminiModel(raw: unknown): CatalogModel | null {
  const model = asRecord(raw);
  if (model === null) return null;

  const resourceName = asString(model.name);
  if (resourceName === null || resourceName.length === 0) return null;

  const id = resourceName.replace(/^models\//, '');
  if (id.length === 0 || EXCLUDED.test(id)) return null;

  const methods = asStringArray(model.supportedGenerationMethods);
  if (!methods.includes('generateContent')) return null;

  return {
    provider: 'gemini',
    id,
    name: asString(model.displayName) ?? id,
    description: asString(model.description) ?? '',
    contextLength: asNumber(model.inputTokenLimit) ?? 0,
    maxOutputTokens: asNumber(model.outputTokenLimit),
    capabilities: inferGeminiCapabilities(id),
    // models.list publishes no pricing. Absence is not evidence of a free model, so the
    // catalog reports `null` rather than guessing, and the picker shows pricing as unknown.
    pricing: null,
    isFree: false,
    createdAt: null,
  };
}

/**
 * Gemini's Model resource exposes no capability flags — only `supportedGenerationMethods`
 * and `thinking`. Capabilities are therefore inferred from the documented model families,
 * which means a newly released family is invisible here until this pattern is updated.
 * Revisit whenever Google ships a new generation.
 */
export function inferGeminiCapabilities(id: string): readonly AiCapability[] {
  const capabilities: AiCapability[] = [];
  if (VISION_FAMILY.test(id)) capabilities.push('vision');
  capabilities.push('structured', 'tools');
  return capabilities;
}
