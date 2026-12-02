import { create } from 'zustand';
import { getSetting, setSetting } from '../storageGuard';
import { useStore } from '../../store/useStore';
import fallback from './catalog-fallback.json';
import { slimModelsDev, type CatalogModel, type ModelsDevApi } from './modelsDev';
import { parseKeys } from './rotation';
import { PROVIDER_IDS, type ProviderId } from './providerIds';

export type { CatalogModel };

export const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
const CATALOG_KEY = 'catalog';
const FALLBACK = fallback as CatalogModel[];

type Cached = { fetchedAt: string; models: CatalogModel[]; live: Partial<Record<ProviderId, string[]>> };

type CatalogState = Cached & {
  loading: boolean;
  error?: string;
  /** Loads the Dexie copy, refreshing when it is older than 24 h. */
  ensure: () => Promise<void>;
  refresh: () => Promise<void>;
};

/** Catalog entries narrowed to what each key can actually reach; live ids missing from the catalog are added bare. */
export function mergeLive(models: CatalogModel[], live: Partial<Record<ProviderId, string[]>>): CatalogModel[] {
  const out = models.filter((m) => !live[m.provider] || live[m.provider]!.includes(m.id));
  for (const [provider, ids] of Object.entries(live) as [ProviderId, string[]][]) {
    for (const id of ids) {
      if (!out.some((m) => m.provider === provider && m.id === id)) out.push({ provider, id, name: id });
    }
  }
  return out;
}

async function probeLive(): Promise<Partial<Record<ProviderId, string[]>>> {
  const { providerDef, probeEndpoint } = await import('./providers');
  const { apiKeys, preferences } = useStore.getState();
  const inUse = new Set([preferences.aiProvider, ...Object.values(preferences.routes ?? {}).flatMap((r) => r?.models.map((m) => m.provider) ?? [])]);
  const entries = await Promise.all(
    PROVIDER_IDS.map(async (id) => {
      if (id === 'ondevice') return null; // runs in the browser: there is no endpoint to list
      const def = providerDef(id);
      const key = parseKeys(apiKeys[id])[0]?.key ?? '';
      const baseURL = preferences.baseURLs?.[id] || def.baseURL;
      if (!baseURL || (!key && !def.keyOptional)) return null;
      // Probing localhost raises Chrome's local-network prompt, so only touch servers the user set up or uses.
      if (!key && !preferences.baseURLs?.[id] && !inUse.has(id)) return null;
      try {
        const ids = await probeEndpoint(baseURL, key, key ? def.authHeaders?.(key) : undefined);
        return [id, ids.map((m) => m.replace(/^models\//, ''))] as const; // Gemini lists `models/<id>`
      } catch {
        return null; // a dead key or stopped local server just keeps the catalog list
      }
    }),
  );
  return Object.fromEntries(entries.filter((e) => e !== null));
}

let loaded = false;

export const useCatalog = create<CatalogState>((set, get) => ({
  fetchedAt: '',
  models: FALLBACK,
  live: {},
  loading: false,

  ensure: async () => {
    if (!loaded) {
      loaded = true;
      const cached = await getSetting<Cached | null>(CATALOG_KEY, null);
      if (cached) set(cached);
    }
    const age = Date.now() - Date.parse(get().fetchedAt || '0');
    if (age > CATALOG_TTL_MS && !get().loading) await get().refresh();
  },

  refresh: async () => {
    set({ loading: true, error: undefined });
    let models = get().models;
    let error: string | undefined;
    try {
      const res = await fetch('https://models.dev/api.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      models = slimModelsDev((await res.json()) as ModelsDevApi);
    } catch (err) {
      error = `Could not update the catalog (${err instanceof Error ? err.message : 'offline'}); using the saved list.`;
    }
    const live = await probeLive();
    const next: Cached = { fetchedAt: error ? get().fetchedAt : new Date().toISOString(), models, live };
    set({ ...next, loading: false, error });
    await setSetting(CATALOG_KEY, next);
  },
}));

/** Every selectable model: catalog merged with live lists. */
export const allModels = (s: Pick<CatalogState, 'models' | 'live'> = useCatalog.getState()) => mergeLive(s.models, s.live);
