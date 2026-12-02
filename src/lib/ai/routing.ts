import type { ApiKeyItem, ApiKeys, AppPreferences } from '../../store/useStore';
import { isTaskEnabled, onDeviceModel } from '../ondevice/models';
import { isEncrypted } from '../vault';
import { classifyError } from './errors';
import type { CatalogModel } from './modelsDev';
import { PROVIDER_FLAGS, type ProviderId } from './providerIds';
import { parseKeys } from './rotation';

export const TASKS = ['chat', 'tailor', 'extract', 'ats-review', 'rewrite'] as const;
export type Task = (typeof TASKS)[number];

export const TASK_LABELS: Record<Task, string> = {
  chat: 'Coach chat',
  tailor: 'Tailor resume',
  extract: 'Import (extract profile)',
  'ats-review': 'ATS review',
  rewrite: 'Rewrite bullets',
};

export type ModelRef = { provider: ProviderId; model: string };
export type Route = { models: ModelRef[]; temperature?: number; maxTokens?: number };

export const refKey = (r: ModelRef) => `${r.provider}:${r.model}`;

export function isUsable(provider: ProviderId, apiKeys: ApiKeys, prefs: AppPreferences): boolean {
  const def = PROVIDER_FLAGS[provider];
  if (!(prefs.baseURLs?.[provider] || def.baseURL)) return false;
  // Sealed keys count: a locked vault should prompt for the passphrase, not claim there is no model.
  const sealed = Array.isArray(apiKeys[provider]) && (apiKeys[provider] as ApiKeyItem[]).some((k) => k.enabled !== false && isEncrypted(k.key));
  return !!def.keyOptional || sealed || parseKeys(apiKeys[provider]).length > 0;
}

/** Cheapest model (input + output price) that supports structured output, among providers with a key. */
export function cheapestStructured(models: CatalogModel[], usable: (p: ProviderId) => boolean): ModelRef | undefined {
  const best = models
    .filter((m) => m.structured && m.costIn !== undefined && m.costOut !== undefined && usable(m.provider))
    .sort((a, b) => a.costIn! + a.costOut! - (b.costIn! + b.costOut!))[0];
  return best && { provider: best.provider, model: best.id };
}

const dedupe = (refs: ModelRef[]) => refs.filter((r, i) => refs.findIndex((o) => refKey(o) === refKey(r)) === i);

/** An on-device model only routes to a task whose eval passed; cloud refs always pass. */
const enabledForTask = (ref: ModelRef, task: Task) =>
  ref.provider !== 'ondevice' || (!!onDeviceModel(ref.model) && isTaskEnabled(ref.model, task));

/** The task's own route if set; otherwise the default model (extract prefers the cheapest structured model first). */
export function resolveRoute(task: Task, prefs: AppPreferences, apiKeys: ApiKeys, catalog: CatalogModel[]): Route {
  const own = prefs.routes?.[task];
  const ownModels = own?.models.filter((r) => enabledForTask(r, task)) ?? [];
  if (ownModels.length) return { ...own, models: ownModels };
  const fallback: ModelRef = { provider: prefs.aiProvider, model: prefs.aiModel };
  if (task === 'extract') {
    const cheap = cheapestStructured(catalog, (p) => isUsable(p, apiKeys, prefs));
    return { ...own, models: dedupe(cheap ? [cheap, fallback] : [fallback]).filter((r) => enabledForTask(r, task)) };
  }
  return { ...own, models: [fallback].filter((r) => enabledForTask(r, task)) };
}

/** Tries each model of the chain in order; a stop by the user ends the run at once. */
export async function runWithFallback<T>(route: Route, run: (ref: ModelRef) => Promise<T>): Promise<T> {
  let lastError: unknown = new Error('No model set. Pick one in Settings > Models.');
  for (const ref of route.models) {
    if (!ref.model) continue;
    try {
      return await run(ref);
    } catch (err) {
      if (classifyError(err) === 'aborted') throw err;
      lastError = err;
      if (route.models.length > 1) console.warn(`[${refKey(ref)}] failed, trying the next model...`);
    }
  }
  throw lastError;
}
