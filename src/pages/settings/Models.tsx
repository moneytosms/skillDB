import { useEffect } from 'react';
import { Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { ModelSelector } from '../../components/ModelSelector';
import { allModels, useCatalog } from '../../lib/ai/catalog';
import { resolveRoute, TASK_LABELS, TASKS, type ModelRef, type Route, type Task } from '../../lib/ai/routing';
import { SectionHeader, SettingRow } from './SectionHeader';

const ago = (iso: string) => {
  if (!iso) return 'never updated (using the built-in list)';
  const h = Math.round((Date.now() - Date.parse(iso)) / 36e5);
  return h < 1 ? 'updated less than an hour ago' : `updated ${h} h ago`;
};

function RouteEditor({ task }: { task: Task }) {
  const { apiKeys, preferences, updatePreferences } = useStore();
  const catalog = useCatalog();
  const own = preferences.routes?.[task];
  const resolved = resolveRoute(task, preferences, apiKeys, allModels(catalog));
  const custom = !!own?.models.length;

  const save = (next: Route | undefined) => updatePreferences({ routes: { ...preferences.routes, [task]: next } });
  const setModels = (models: ModelRef[]) => save({ ...own, models });
  const models = custom ? own!.models : resolved.models;

  return (
    <div className="py-5 first:pt-0 last:pb-0 border-b border-border last:border-0 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-medium text-sm">{TASK_LABELS[task]}</h3>
          <p className="text-sm text-muted-foreground">
            {custom
              ? 'Tried top to bottom; the next model takes over when one fails.'
              : task === 'extract'
                ? 'Default: the cheapest model with structured output among your keys, then the default model.'
                : 'Uses the default model.'}
          </p>
        </div>
        {custom && (
          <button onClick={() => save({ ...own, models: [] })} className="text-xs text-muted-foreground hover:text-foreground whitespace-nowrap">
            Reset to default
          </button>
        )}
      </div>
      <ol className="space-y-2">
        {models.map((ref, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-16 shrink-0">{i === 0 ? 'Primary' : `Fallback ${i}`}</span>
            <ModelSelector
              label={`${TASK_LABELS[task]} ${i === 0 ? 'primary' : `fallback ${i}`}`}
              value={ref}
              onChange={(next) => setModels(models.map((m, j) => (j === i ? next : m)))}
              className="flex-1"
            />
            {custom && models.length > 1 && (
              <button onClick={() => setModels(models.filter((_, j) => j !== i))} aria-label={`Remove ${i === 0 ? 'primary' : `fallback ${i}`}`} className="p-1 text-muted-foreground hover:text-destructive">
                <X size={16} />
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <button onClick={() => setModels([...models, models[models.length - 1]])} className="inline-flex items-center gap-1 text-xs font-medium bg-muted hover:bg-accent px-2.5 py-1.5 rounded-md">
          <Plus size={14} /> Add fallback
        </button>
        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          Temperature
          <input
            type="number"
            min={0}
            max={2}
            step={0.1}
            value={own?.temperature ?? ''}
            placeholder="auto"
            onChange={(e) => save({ ...own, models: own?.models ?? [], temperature: e.target.value === '' ? undefined : Number(e.target.value) })}
            className="w-20 px-2 py-1 text-sm"
          />
        </label>
        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          Max tokens
          <input
            type="number"
            min={1}
            step={256}
            value={own?.maxTokens ?? ''}
            placeholder="auto"
            onChange={(e) => save({ ...own, models: own?.models ?? [], maxTokens: e.target.value === '' ? undefined : Number(e.target.value) })}
            className="w-24 px-2 py-1 text-sm"
          />
        </label>
      </div>
    </div>
  );
}

export default function Models() {
  const { preferences, updatePreferences } = useStore();
  const catalog = useCatalog();

  useEffect(() => {
    void catalog.ensure();
  }, []); // load once on open; ensure() is stable

  return (
    <>
      <SectionHeader title="Models" description="Which model runs each task, and what to try when it fails." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm mb-4">
        <SettingRow label="Default model" help="Used by every task without its own route.">
          <ModelSelector
            label="Default model"
            value={{ provider: preferences.aiProvider, model: preferences.aiModel }}
            onChange={(ref) => updatePreferences({ aiProvider: ref.provider, aiModel: ref.model })}
            className="w-full"
          />
        </SettingRow>
        <SettingRow label="Model catalog" help={`From models.dev and your keys' model lists, ${ago(catalog.fetchedAt)}. ${allModels(catalog).length} models.`}>
          <div className="space-y-1">
            <button
              onClick={() => void catalog.refresh()}
              disabled={catalog.loading}
              className="inline-flex items-center gap-2 bg-muted hover:bg-accent px-3 py-2 rounded-md text-sm font-medium disabled:opacity-50"
            >
              {catalog.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh now
            </button>
            {catalog.error && <p role="status" className="text-xs text-destructive">{catalog.error}</p>}
          </div>
        </SettingRow>
      </div>
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        {TASKS.map((task) => (
          <RouteEditor key={task} task={task} />
        ))}
      </div>
    </>
  );
}
