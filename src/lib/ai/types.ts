export const AI_PROVIDERS = ['openrouter', 'gemini'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export function isAiProvider(value: string): value is AiProvider {
  return (AI_PROVIDERS as readonly string[]).includes(value);
}

/**
 * Capabilities a call site can demand. `lib/ai` refuses to dispatch a request whose
 * required capabilities the chosen model does not advertise — see ARCHITECTURE.md §8.1.
 */
export const AI_CAPABILITIES = ['vision', 'structured', 'tools'] as const;
export type AiCapability = (typeof AI_CAPABILITIES)[number];

export interface ModelPricing {
  /** USD per million input tokens. */
  readonly inputPerMillion: number;
  /** USD per million output tokens. */
  readonly outputPerMillion: number;
}

export interface CatalogModel {
  readonly provider: AiProvider;
  /** Exact value to send as `model` in a completion request. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly contextLength: number;
  readonly maxOutputTokens: number | null;
  readonly capabilities: readonly AiCapability[];
  /** `null` when the provider does not publish per-model pricing (Gemini). */
  readonly pricing: ModelPricing | null;
  readonly isFree: boolean;
  /** Provider-published creation time in ms, or `null` when unknown. */
  readonly createdAt: number | null;
}

export interface ModelCatalog {
  readonly provider: AiProvider;
  readonly fetchedAt: number;
  readonly models: readonly CatalogModel[];
}

export class AiProviderError extends Error {
  override readonly name = 'AiProviderError';
  readonly provider: AiProvider;
  readonly status: number | null;

  constructor(provider: AiProvider, message: string, status: number | null = null) {
    super(message);
    this.provider = provider;
    this.status = status;
  }
}

export function hasCapabilities(
  model: CatalogModel,
  required: readonly AiCapability[],
): boolean {
  return required.every((capability) => model.capabilities.includes(capability));
}

export function missingCapabilities(
  model: CatalogModel,
  required: readonly AiCapability[],
): readonly AiCapability[] {
  return required.filter((capability) => !model.capabilities.includes(capability));
}
