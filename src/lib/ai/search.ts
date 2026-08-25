import type { AiCapability, AiProvider, CatalogModel } from './types';

export interface ModelQuery {
  readonly text?: string;
  readonly provider?: AiProvider;
  readonly capabilities?: readonly AiCapability[];
  readonly freeOnly?: boolean;
  readonly minContext?: number;
  readonly limit?: number;
}

export interface ModelMatch {
  readonly model: CatalogModel;
  readonly score: number;
}

const DEFAULT_LIMIT = 50;

const WEIGHT = {
  exactId: 1000,
  idPrefix: 500,
  idSubstring: 200,
  nameSubstring: 150,
  descriptionSubstring: 40,
} as const;

/**
 * Every whitespace-separated term must match somewhere, so `gemini vision` narrows rather
 * than widens. Ranking is the sum of per-term weights; ties break on free, then context, then
 * name, so the order is stable across requests.
 */
export function searchModels(
  models: readonly CatalogModel[],
  query: ModelQuery = {},
): readonly ModelMatch[] {
  const terms = tokenize(query.text ?? '');
  const matches: ModelMatch[] = [];

  for (const model of models) {
    if (!passesFilters(model, query)) continue;

    let score = 0;
    let matchedEveryTerm = true;
    for (const term of terms) {
      const termScore = scoreTerm(model, term);
      if (termScore === 0) {
        matchedEveryTerm = false;
        break;
      }
      score += termScore;
    }
    if (!matchedEveryTerm) continue;

    matches.push({ model, score });
  }

  matches.sort(compareMatches);
  return matches.slice(0, query.limit ?? DEFAULT_LIMIT);
}

function passesFilters(model: CatalogModel, query: ModelQuery): boolean {
  if (query.provider !== undefined && model.provider !== query.provider) return false;
  if (query.freeOnly === true && !model.isFree) return false;
  if (query.minContext !== undefined && model.contextLength < query.minContext) return false;
  for (const capability of query.capabilities ?? []) {
    if (!model.capabilities.includes(capability)) return false;
  }
  return true;
}

function scoreTerm(model: CatalogModel, term: string): number {
  const id = model.id.toLowerCase();
  if (id === term) return WEIGHT.exactId;

  let score = 0;
  if (id.startsWith(term)) score += WEIGHT.idPrefix;
  else if (id.includes(term)) score += WEIGHT.idSubstring;
  if (model.name.toLowerCase().includes(term)) score += WEIGHT.nameSubstring;
  if (score === 0 && model.description.toLowerCase().includes(term)) {
    score += WEIGHT.descriptionSubstring;
  }
  return score;
}

function compareMatches(a: ModelMatch, b: ModelMatch): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.model.isFree !== b.model.isFree) return a.model.isFree ? -1 : 1;
  if (b.model.contextLength !== a.model.contextLength) {
    return b.model.contextLength - a.model.contextLength;
  }
  return a.model.id.localeCompare(b.model.id);
}

export function tokenize(text: string): readonly string[] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter((term) => term.length > 0);
}
