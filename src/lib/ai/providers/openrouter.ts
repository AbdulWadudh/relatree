import { asLooseNumber, asRecord, asString, asStringArray } from '../parse';
import type { AiCapability, CatalogModel } from '../types';
import { AiProviderError } from '../types';

const CATALOG_ENDPOINT = 'https://openrouter.ai/api/v1/models';
const KEY_ENDPOINT = 'https://openrouter.ai/api/v1/key';

/** OpenRouter publishes pricing per token; the catalog stores per million. */
const TOKENS_PER_MILLION = 1_000_000;

/**
 * The catalog endpoint is public. A user can browse and search every model before pasting a
 * key, which is the whole point of a bring-your-own-key flow.
 */
export async function fetchOpenRouterModels(
  apiKey?: string,
  signal?: AbortSignal,
): Promise<readonly CatalogModel[]> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey !== undefined && apiKey.length > 0) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(CATALOG_ENDPOINT, { headers, signal });
  if (!response.ok) {
    throw new AiProviderError(
      'openrouter',
      `Could not load the OpenRouter model catalog (HTTP ${response.status}).`,
      response.status,
    );
  }

  const payload = asRecord(await response.json());
  const entries = payload === null ? [] : payload.data;
  const models: CatalogModel[] = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    const model = normalizeOpenRouterModel(entry);
    if (model !== null) models.push(model);
  }
  return models;
}

/** Verifies a user-supplied key and returns the label OpenRouter has on file for it. */
export async function verifyOpenRouterKey(
  apiKey: string,
  signal?: AbortSignal,
): Promise<{ readonly label: string | null; readonly isFreeTier: boolean }> {
  const response = await fetch(KEY_ENDPOINT, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
    signal,
  });
  if (response.status === 401 || response.status === 403) {
    throw new AiProviderError(
      'openrouter',
      'That OpenRouter key was rejected.',
      response.status,
    );
  }
  if (!response.ok) {
    throw new AiProviderError(
      'openrouter',
      `Could not verify the key (HTTP ${response.status}).`,
      response.status,
    );
  }

  const data = asRecord(asRecord(await response.json())?.data);
  const limit = data === null ? null : asLooseNumber(data.limit);
  return {
    label: data === null ? null : asString(data.label),
    // A hard spend limit of 0, or no limit remaining, means only free endpoints will serve.
    isFreeTier: limit === 0,
  };
}

export function normalizeOpenRouterModel(raw: unknown): CatalogModel | null {
  const model = asRecord(raw);
  if (model === null) return null;

  const id = asString(model.id);
  if (id === null || id.length === 0) return null;

  const architecture = asRecord(model.architecture);
  const inputModalities = asStringArray(architecture?.input_modalities);
  const supported = asStringArray(model.supported_parameters);
  const topProvider = asRecord(model.top_provider);
  const pricing = readPricing(model.pricing);

  const capabilities: AiCapability[] = [];
  if (inputModalities.includes('image')) capabilities.push('vision');
  if (supported.includes('structured_outputs')) capabilities.push('structured');
  if (supported.includes('tools')) capabilities.push('tools');

  const createdSeconds = asLooseNumber(model.created);

  return {
    provider: 'openrouter',
    id,
    name: asString(model.name) ?? id,
    description: asString(model.description) ?? '',
    contextLength:
      asLooseNumber(model.context_length) ?? asLooseNumber(topProvider?.context_length) ?? 0,
    maxOutputTokens: asLooseNumber(topProvider?.max_completion_tokens),
    capabilities,
    pricing,
    // Trust published pricing over the `:free` suffix — the suffix is a routing hint, and
    // some zero-cost endpoints do not carry it.
    isFree: pricing !== null && pricing.inputPerMillion === 0 && pricing.outputPerMillion === 0,
    createdAt: createdSeconds === null ? null : createdSeconds * 1000,
  };
}

function readPricing(raw: unknown): CatalogModel['pricing'] {
  const pricing = asRecord(raw);
  if (pricing === null) return null;
  const prompt = asLooseNumber(pricing.prompt);
  const completion = asLooseNumber(pricing.completion);
  if (prompt === null || completion === null) return null;
  return {
    inputPerMillion: prompt * TOKENS_PER_MILLION,
    outputPerMillion: completion * TOKENS_PER_MILLION,
  };
}
