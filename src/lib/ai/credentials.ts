import { seal, unseal } from '../vault/seal';
import { loadCatalog } from './catalog';
import { verifyGeminiKey } from './providers/gemini';
import { verifyOpenRouterKey } from './providers/openrouter';
import type { AiCapability, AiProvider, CatalogModel } from './types';
import { AiProviderError, missingCapabilities } from './types';

/** What is safe to send to the browser. Never includes the key itself. */
export interface PublicCredential {
  readonly id: string;
  readonly provider: AiProvider;
  readonly label: string | null;
  readonly keyHint: string;
  readonly modelId: string;
  readonly isActive: boolean;
}

/** What is written to `AiCredential`. `sealedKey` is opaque without the vault key. */
export interface SealedCredential {
  readonly provider: AiProvider;
  readonly sealedKey: string;
  readonly keyHint: string;
  readonly label: string | null;
  readonly modelId: string;
}

export interface VerifiedKey {
  readonly provider: AiProvider;
  readonly label: string | null;
  readonly models: readonly CatalogModel[];
}

/**
 * Verifies a key against its provider and returns the catalog it unlocks, so the settings UI
 * can populate the model picker from the same round trip that validated the key.
 */
export async function verifyKey(
  provider: AiProvider,
  apiKey: string,
  signal?: AbortSignal,
): Promise<VerifiedKey> {
  const trimmed = apiKey.trim();
  if (trimmed.length === 0) {
    throw new AiProviderError(provider, 'Enter an API key.');
  }

  let label: string | null = null;
  if (provider === 'openrouter') {
    label = (await verifyOpenRouterKey(trimmed, signal)).label;
  } else {
    await verifyGeminiKey(trimmed, signal);
  }

  const catalog = await loadCatalog(provider, { apiKey: trimmed, signal, refresh: true });
  return { provider, label, models: catalog.models };
}

/**
 * Verification happens before sealing so a key is never persisted unless the provider has
 * confirmed it, and the chosen model is re-checked against the live catalog rather than
 * trusted from the client.
 */
export async function prepareCredential(
  provider: AiProvider,
  apiKey: string,
  modelId: string,
  vaultKeyHex: string,
  signal?: AbortSignal,
): Promise<SealedCredential> {
  const trimmed = apiKey.trim();
  const verified = await verifyKey(provider, trimmed, signal);

  const model = verified.models.find((candidate) => candidate.id === modelId);
  if (model === undefined) {
    throw new AiProviderError(provider, `Model "${modelId}" is not available on this key.`);
  }

  return {
    provider,
    sealedKey: await seal(trimmed, vaultKeyHex),
    keyHint: maskKey(trimmed),
    label: verified.label,
    modelId: model.id,
  };
}

export function openCredential(
  credential: Pick<SealedCredential, 'sealedKey'>,
  vaultKeyHex: string,
): Promise<string> {
  return unseal(credential.sealedKey, vaultKeyHex);
}

/**
 * Keeps enough of the key to be recognisable in a list of several, and not enough to be
 * useful if the hint leaks. Short keys are fully redacted rather than partly revealed.
 */
export function maskKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 12) return '••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

/**
 * The gate every call site passes through. A model the user picked months ago may have lost
 * an endpoint that supported structured output, so this is checked per request against the
 * live catalog rather than once at save time.
 */
export function assertSupports(model: CatalogModel, required: readonly AiCapability[]): void {
  const missing = missingCapabilities(model, required);
  if (missing.length === 0) return;
  throw new AiProviderError(
    model.provider,
    `${model.name} does not support ${missing.join(' or ')}. Choose a different model in settings.`,
  );
}
