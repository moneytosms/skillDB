import type { ProviderId } from './providers';

// No relative value imports: scripts/build-fallback-catalog.mjs loads this file straight into Node.

export type CatalogModel = {
  provider: ProviderId;
  id: string;
  name: string;
  reasoning?: true;
  vision?: true;
  structured?: true;
  context?: number;
  costIn?: number; // USD per 1M tokens
  costOut?: number;
  released?: string;
};

/** models.dev provider id for each of ours; local and custom servers have no entry. */
export const MODELS_DEV_IDS: Partial<Record<ProviderId, string>> = {
  gemini: 'google',
  openai: 'openai',
  anthropic: 'anthropic',
  groq: 'groq',
  openrouter: 'openrouter',
  mistral: 'mistral',
  cerebras: 'cerebras',
  deepseek: 'deepseek',
  xai: 'xai',
  together: 'togetherai',
};

type RawModel = {
  id: string;
  name?: string;
  type?: string;
  status?: string;
  reasoning?: boolean;
  structured_output?: boolean | null;
  modalities?: { input?: string[]; output?: string[] };
  limit?: { context?: number };
  cost?: { input?: number; output?: number };
  release_date?: string;
};

export type ModelsDevApi = Record<string, { models?: Record<string, RawModel> } | undefined>;

/** Text chat models of our providers, newest first, deprecated ones dropped; `perProvider` caps each list. */
export function slimModelsDev(api: ModelsDevApi, perProvider = Infinity): CatalogModel[] {
  return (Object.entries(MODELS_DEV_IDS) as [ProviderId, string][]).flatMap(([provider, devId]) =>
    Object.values(api[devId]?.models ?? {})
      .filter((m) => (!m.type || m.type === 'chat') && m.status !== 'deprecated')
      .filter((m) => m.modalities?.output?.includes('text') ?? true)
      .sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''))
      .slice(0, perProvider)
      .map(
        (m): CatalogModel => ({
          provider,
          id: m.id,
          name: m.name ?? m.id,
          ...(m.reasoning && { reasoning: true }),
          ...(m.modalities?.input?.includes('image') && { vision: true }),
          ...(m.structured_output && { structured: true }),
          ...(m.limit?.context && { context: m.limit.context }),
          ...(m.cost?.input !== undefined && { costIn: m.cost.input }),
          ...(m.cost?.output !== undefined && { costOut: m.cost.output }),
          ...(m.release_date && { released: m.release_date }),
        }),
      ),
  );
}
