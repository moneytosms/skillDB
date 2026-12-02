import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronsUpDown, KeyRound, Star } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/src/components/ui/command';
import { useStore } from '@/src/store/useStore';
import { allModels, useCatalog, type CatalogModel } from '@/src/lib/ai/catalog';
import { isUsable, refKey, resolveRoute, TASK_LABELS, TASKS, type ModelRef, type Task } from '@/src/lib/ai/routing';
import { PROVIDER_IDS, PROVIDERS, type ProviderId } from '@/src/lib/ai/providers';
import { isTaskEnabled, ONDEVICE_MODELS, onDeviceModel } from '@/src/lib/ondevice/models';
import { cn } from '@/src/lib/utils';

const FAST: ProviderId[] = ['groq', 'cerebras'];
const MAX_RECENT = 5;

export function modelBadges(m: CatalogModel): string[] {
  const free = m.costIn === 0 && m.costOut === 0;
  return [
    free && 'free',
    FAST.includes(m.provider) && 'fast',
    m.reasoning && 'reasoning',
    m.vision && 'vision',
    m.structured && 'JSON',
    m.context && `${m.context >= 1e6 ? `${+(m.context / 1e6).toFixed(1)}M` : `${Math.round(m.context / 1000)}k`} ctx`,
    !free && m.costIn !== undefined && m.costOut !== undefined && `$${m.costIn}/$${m.costOut} per 1M`,
  ].filter((b): b is string => !!b);
}

const fromKey = (key: string): ModelRef => {
  const i = key.indexOf(':');
  return { provider: key.slice(0, i) as ProviderId, model: key.slice(i + 1) };
};

export function modelLabel(ref: ModelRef, models: CatalogModel[] = allModels()): string {
  const m = models.find((x) => x.provider === ref.provider && x.id === ref.model);
  return `${PROVIDERS[ref.provider]?.name ?? ref.provider} · ${m?.name ?? onDeviceModel(ref.model)?.label ?? (ref.model || 'no model')}`;
}

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value?: ModelRef;
  onSelect: (ref: ModelRef) => void;
  title?: string;
  task?: Task;
};

export function ModelPickerDialog({ open, onOpenChange, value, onSelect, title = 'Choose a model', task }: DialogProps) {
  const navigate = useNavigate();
  const { apiKeys, preferences, updatePreferences } = useStore();
  const catalog = useCatalog();
  const [search, setSearch] = useState('');
  const models = useMemo(() => allModels(catalog), [catalog.models, catalog.live]);

  useEffect(() => {
    if (open) {
      setSearch('');
      void catalog.ensure();
    }
  }, [open]); // catalog.ensure is stable; re-run only when opened

  const favorites = preferences.favoriteModels ?? [];
  const recent = (preferences.recentModels ?? []).filter((k) => !favorites.includes(k));
  const byKey = new Map(models.map((m) => [refKey({ provider: m.provider, model: m.id }), m]));
  const usable = (p: ProviderId) => isUsable(p, apiKeys, preferences);
  const onDeviceEnabled = (id: string) => (task ? isTaskEnabled(id, task) : TASKS.some((t) => isTaskEnabled(id, t)));

  const pick = (ref: ModelRef) => {
    const key = refKey(ref);
    updatePreferences({ recentModels: [key, ...(preferences.recentModels ?? []).filter((k) => k !== key)].slice(0, MAX_RECENT) });
    onSelect(ref);
    onOpenChange(false);
  };

  const toggleFavorite = (key: string) =>
    updatePreferences({ favoriteModels: favorites.includes(key) ? favorites.filter((k) => k !== key) : [...favorites, key] });

  const row = (key: string, group: string) => {
    const ref = fromKey(key);
    const m = byKey.get(key) ?? { provider: ref.provider, id: ref.model, name: ref.model };
    const fav = favorites.includes(key);
    const current = value && refKey(value) === key;
    return (
      <CommandItem
        key={`${group}-${key}`}
        value={`${group} ${key} ${m.name} ${PROVIDERS[m.provider]?.name}`}
        disabled={!usable(m.provider)}
        onSelect={() => pick(ref)}
        className={cn('items-start', current && 'font-medium')}
      >
        <div className="flex-1 min-w-0">
          <div className="truncate">
            {m.name} <span className="text-xs text-muted-foreground font-mono">{m.id !== m.name ? m.id : ''}</span>
          </div>
          <div className="flex flex-wrap gap-1 mt-1">
            {group !== m.provider && <Badge>{PROVIDERS[m.provider]?.name}</Badge>}
            {modelBadges(m).map((b) => (
              <Badge key={b}>{b}</Badge>
            ))}
          </div>
        </div>
        <button
          type="button"
          aria-label={fav ? `Remove ${m.name} from favourites` : `Add ${m.name} to favourites`}
          aria-pressed={fav}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(key);
          }}
          className="p-1 rounded hover:bg-muted pointer-events-auto"
        >
          <Star className={fav ? 'fill-current text-foreground' : ''} />
        </button>
      </CommandItem>
    );
  };

  const typed = search.trim();
  const fallbackProvider = value?.provider ?? preferences.aiProvider;

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={title} description="Search models by name, id or provider" className="sm:max-w-2xl">
      <CommandInput placeholder="Search models" value={search} onValueChange={setSearch} />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>No model matches.</CommandEmpty>
        {favorites.length > 0 && <CommandGroup heading="Favourites">{favorites.map((k) => row(k, 'fav'))}</CommandGroup>}
        {recent.length > 0 && <CommandGroup heading="Recent">{recent.map((k) => row(k, 'recent'))}</CommandGroup>}
        {PROVIDER_IDS.filter((p) => p !== 'ondevice').map((p) =>
          usable(p) ? (
            <CommandGroup key={p} heading={PROVIDERS[p].name}>
              {models.filter((m) => m.provider === p).map((m) => row(refKey({ provider: p, model: m.id }), p))}
            </CommandGroup>
          ) : (
            <CommandGroup key={p} heading={PROVIDERS[p].name}>
              <CommandItem
                value={`add key ${PROVIDERS[p].name} ${p}`}
                onSelect={() => {
                  onOpenChange(false);
                  navigate('/settings/providers');
                }}
                className="text-muted-foreground"
              >
                <KeyRound /> Add a key to use {PROVIDERS[p].name} models
              </CommandItem>
            </CommandGroup>
          ),
        )}
        <CommandGroup heading="On-device (Beta)">
          {ONDEVICE_MODELS.map((m) => {
            const on = onDeviceEnabled(m.id);
            return (
              <CommandItem
                key={m.id}
                value={`on-device ${m.id} ${m.label}`}
                disabled={!on}
                onSelect={() => pick({ provider: 'ondevice', model: m.id })}
                className={cn('items-start', !on && 'text-muted-foreground')}
              >
                <div className="flex-1 min-w-0">
                  <div className="truncate">{m.label}</div>
                  <div className="text-xs text-muted-foreground mt-1">{on ? m.note : 'Not enabled: fails the on-device eval for this task'}</div>
                </div>
              </CommandItem>
            );
          })}
        </CommandGroup>
        {typed && usable(fallbackProvider) && (
          <CommandGroup heading="Exact model ID">
            <CommandItem value={`exact ${typed}`} onSelect={() => pick({ provider: fallbackProvider, model: typed })}>
              Use "{typed}" with {PROVIDERS[fallbackProvider].name}
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
      <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {catalog.loading ? 'Updating catalog...' : catalog.error ?? `${models.length} models`}
      </div>
    </CommandDialog>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="text-[11px] leading-4 px-1.5 rounded border border-border text-muted-foreground">{children}</span>;
}

export function ModelSelector({
  value,
  onChange,
  label = 'Model',
  className,
  task,
}: {
  value: ModelRef;
  onChange: (ref: ModelRef) => void;
  label?: string;
  className?: string;
  task?: Task;
}) {
  const [open, setOpen] = useState(false);
  const catalog = useCatalog();
  const text = modelLabel(value, allModels(catalog));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${label}: ${text}`}
        className={cn('inline-flex items-center gap-2 border border-input bg-background rounded-md px-3 py-2 text-sm text-left min-w-0', className)}
      >
        <span className="truncate flex-1">{text}</span>
        <ChevronsUpDown size={14} className="text-muted-foreground shrink-0" />
      </button>
      <ModelPickerDialog open={open} onOpenChange={setOpen} value={value} onSelect={onChange} title={label} task={task} />
    </>
  );
}

/** Selector bound to a task's primary model; picking one keeps the task's fallbacks and settings. */
export function TaskModelSelector({ task, className }: { task: Task; className?: string }) {
  const { apiKeys, preferences, updatePreferences } = useStore();
  const catalog = useCatalog();
  const route = resolveRoute(task, preferences, apiKeys, allModels(catalog));
  const own = preferences.routes?.[task];
  return (
    <ModelSelector
      label={`${TASK_LABELS[task]} model`}
      task={task}
      value={route.models[0] ?? { provider: preferences.aiProvider, model: '' }}
      className={className}
      onChange={(ref) =>
        updatePreferences({ routes: { ...preferences.routes, [task]: { ...own, models: [ref, ...(own?.models.slice(1) ?? [])] } } })
      }
    />
  );
}
