import { useEffect, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronDown, Copy, Eye, EyeOff, GripVertical, Loader2, Plus, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { toast } from 'sonner';
import { ensureVaultUnlocked, useStore, type ApiKeyItem } from '../../store/useStore';
import { toKeyItems } from '../../lib/db';
import { classifyError, type AIErrorKind } from '../../lib/ai/errors';
import { readKeyUsage, type KeyUsage } from '../../lib/ai/usage';
import { detectProvider, PROVIDER_IDS, PROVIDERS, providerDef, testKey, type ProviderId } from '../../lib/ai/providers';
import { Link, useSearchParams } from 'react-router-dom';
import { SectionHeader, SettingRow } from './SectionHeader';
import { NimCard, ProviderSetup } from './ProviderSetup';

type TestResult = { ok: true; text: string; model?: string } | { ok: false; text: string };

const FAILURE_TEXT: Partial<Record<AIErrorKind, string>> = {
  auth: 'invalid: the provider rejected this key',
  rate_limit: 'rate_limited: try again in a minute',
  quota: 'quota: out of credits',
  cors_blocked: 'cors_blocked: the request was blocked or the server is unreachable',
};

const formatTokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function useKeys(id: ProviderId) {
  const { apiKeys, updateApiKeys } = useStore();
  const items = toKeyItems(apiKeys[id]);
  const setItems = (next: ApiKeyItem[]) => updateApiKeys({ [id]: next });
  return { items, setItems };
}

function KeyRow({
  id,
  item,
  usage,
  onChange,
  onRemove,
  onMove,
  first,
  last,
}: {
  id: ProviderId;
  item: ApiKeyItem;
  usage?: KeyUsage;
  onChange: (patch: Partial<ApiKeyItem>) => void;
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
  first: boolean;
  last: boolean;
}) {
  const controls = useDragControls();
  const { preferences, updatePreferences } = useStore();
  const [visible, setVisible] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [using, setUsing] = useState(false);
  const enabled = item.enabled !== false;
  const budget = preferences.monthlyTokenBudget;
  const used = usage ? usage.inputTokens + usage.outputTokens : 0;

  const runTest = async () => {
    setTesting(true);
    setUsing(false);
    try {
      const { count, ms, models } = await testKey(id, item.key.trim(), preferences.baseURLs?.[id]);
      setResult({ ok: true, text: `ok: ${count} models, ${ms} ms`, model: models[0] });
    } catch (err) {
      const kind = classifyError(err);
      setResult({ ok: false, text: FAILURE_TEXT[kind] ?? (err instanceof Error ? err.message : 'failed') });
    }
    setTesting(false);
  };

  const useModel = (model: string) => {
    updatePreferences({ aiProvider: id, aiModel: model });
    setUsing(true);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(item.key);
    toast.success('Key copied.');
  };

  const label = item.name || 'key';

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      className={`bg-muted border border-border rounded-lg p-3 space-y-2 ${enabled ? '' : 'opacity-60'}`}
    >
      <div className="flex gap-2 items-center">
        <button
          onPointerDown={(e) => controls.start(e)}
          aria-hidden="true"
          tabIndex={-1}
          className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
        >
          <GripVertical size={16} />
        </button>
        <input
          type="text"
          value={item.name}
          onChange={(e) => onChange({ name: e.target.value })}
          aria-label="Key label"
          placeholder="Label, e.g. Free tier"
          className="w-1/3 min-w-0 px-2 py-1.5 text-sm"
        />
        <div className="relative flex-1 min-w-0">
          <input
            type={visible ? 'text' : 'password'}
            value={item.key}
            onChange={(e) => {
              onChange({ key: e.target.value });
              setResult(null);
            }}
            aria-label={`${label} value`}
            placeholder="Paste key"
            autoComplete="off"
            spellCheck={false}
            className="w-full px-2 py-1.5 pr-16 text-sm font-mono"
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex">
            <button onClick={() => setVisible((v) => !v)} aria-label={visible ? `Hide ${label}` : `Show ${label}`} className="p-1 text-muted-foreground hover:text-foreground">
              {visible ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button onClick={copy} disabled={!item.key} aria-label={`Copy ${label}`} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-40">
              <Copy size={15} />
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pl-6">
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={enabled} onChange={(e) => onChange({ enabled: e.target.checked })} />
          Enabled
        </label>
        <button
          onClick={runTest}
          disabled={!item.key.trim() || testing}
          className="inline-flex items-center gap-1 font-medium text-foreground hover:underline disabled:opacity-50 disabled:no-underline"
        >
          {testing && <Loader2 size={12} className="animate-spin" />} Test key
        </button>
        {result && (
          <span role="status" className={result.ok ? 'text-foreground' : 'text-destructive'}>{result.text}</span>
        )}
        {result?.ok && result.model &&
          (using ? (
            <span>Using {result.model}</span>
          ) : (
            <button
              onClick={() => useModel(result.model!)}
              className="font-medium text-foreground hover:underline"
            >
              Use this model
            </button>
          ))}
        <span className={budget && used >= budget ? 'text-destructive' : ''}>
          This month: {usage?.requests ?? 0} calls, {formatTokens(used)} tokens{budget ? ` of ${formatTokens(budget)}` : ''}
        </span>
        <span className="ml-auto flex items-center">
          <button onClick={() => onMove(-1)} disabled={first} aria-label={`Move ${label} up`} className="p-1 hover:text-foreground disabled:opacity-30">
            <ArrowUp size={14} />
          </button>
          <button onClick={() => onMove(1)} disabled={last} aria-label={`Move ${label} down`} className="p-1 hover:text-foreground disabled:opacity-30">
            <ArrowDown size={14} />
          </button>
          <button onClick={onRemove} aria-label={`Remove ${label}`} className="p-1 hover:text-destructive">
            <Trash2 size={14} />
          </button>
        </span>
      </div>
    </Reorder.Item>
  );
}

function ProviderCard({ id, open, onToggle, usage }: { id: ProviderId; open: boolean; onToggle: () => void; usage: Record<string, KeyUsage> }) {
  const def = providerDef(id);
  const { preferences, updatePreferences } = useStore();
  const { items, setItems } = useKeys(id);
  const active = items.filter((k) => k.enabled !== false && k.key.trim()).length;

  const patch = (keyId: string, p: Partial<ApiKeyItem>) => setItems(items.map((k) => (k.id === keyId ? { ...k, ...p } : k)));
  const move = (index: number, delta: -1 | 1) => {
    const next = [...items];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setItems(next);
  };

  return (
    <section className="bg-card border border-border rounded-xl shadow-sm">
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 px-5 py-4 text-left">
        <span className="font-medium">{def.name}</span>
        {def.freeTier && <span className="hidden sm:inline text-xs text-muted-foreground truncate">{def.freeTier}</span>}
        <span className="ml-auto text-xs text-muted-foreground whitespace-nowrap">
          {active ? `${active} key${active === 1 ? '' : 's'}` : def.keyOptional ? 'no key needed' : 'no key'}
        </span>
        <ChevronDown size={16} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 border-t border-border pt-4">
          <ProviderSetup id={id} />
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-medium">
              Keys {def.keyOptional && <span className="text-muted-foreground font-normal">(optional)</span>}
            </h3>
            <div className="flex items-center gap-2">
              {items.length > 1 && (
                <select
                  aria-label={`${def.name} rotation`}
                  value={preferences.rotation?.[id] ?? 'priority'}
                  onChange={(e) =>
                    updatePreferences({ rotation: { ...preferences.rotation, [id]: e.target.value as 'priority' | 'round-robin' } })
                  }
                  className="px-2 py-1 text-xs"
                >
                  <option value="priority">Top key first</option>
                  <option value="round-robin">Round-robin</option>
                </select>
              )}
              <button
                onClick={() => setItems([...items, { id: uuidv4(), name: `Key ${items.length + 1}`, key: '' }])}
                className="flex items-center gap-1 text-xs font-medium bg-muted hover:bg-accent px-2.5 py-1.5 rounded-md"
              >
                <Plus size={14} /> Add key
              </button>
            </div>
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground border border-dashed border-border rounded-lg py-6 text-center">No keys yet.</p>
          ) : (
            <>
              <Reorder.Group axis="y" values={items} onReorder={setItems} className="space-y-2">
                {items.map((item, i) => (
                  <KeyRow
                    key={item.id}
                    id={id}
                    item={item}
                    usage={usage[item.id]}
                    onChange={(p) => patch(item.id, p)}
                    onRemove={() => setItems(items.filter((k) => k.id !== item.id))}
                    onMove={(d) => move(i, d)}
                    first={i === 0}
                    last={i === items.length - 1}
                  />
                ))}
              </Reorder.Group>
              {items.length > 1 && (
                <p className="text-xs text-muted-foreground mt-2">
                  {preferences.rotation?.[id] === 'round-robin'
                    ? 'Each call starts at the next key. A key that hits a limit passes the call on.'
                    : 'Calls use the top key; when it hits a rate limit, runs out of credit or is rejected, the next one takes over. Drag to reorder.'}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function PasteKey({ onAdded }: { onAdded: (id: ProviderId) => void }) {
  const store = useStore();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [choice, setChoice] = useState<ProviderId>('openai');

  const add = (id: ProviderId, value: string) => {
    const items = toKeyItems(store.apiKeys[id]);
    store.updateApiKeys({ [id]: [...items, { id: uuidv4(), name: `Key ${items.length + 1}`, key: value }] });
    setPending('');
    setDraft('');
    onAdded(id);
    toast.success(`Added to ${PROVIDERS[id].name}.`);
  };

  const handle = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return setPending('');
    const detected = detectProvider(trimmed);
    if (detected === 'nvidia') {
      setPending('');
      setDraft('');
      toast.error('That is an NVIDIA NIM key. NIM cannot be called from the browser; see the NVIDIA NIM card.');
      return;
    }
    if (detected) return add(detected, trimmed);
    setPending(trimmed);
  };

  return (
    <div className="bg-card border border-border rounded-xl p-5 shadow-sm mb-4 space-y-3">
      <SettingRow label="Paste a key" help="Paste, or type and press Enter. skillDB recognises the provider from the key and files it there." htmlFor="paste-key">
        <input
          id="paste-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="sk-ant-..., gsk_..., AIza..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            handle(e.clipboardData.getData('text'));
          }}
          onKeyDown={(e) => e.key === 'Enter' && handle(draft)}
          className="w-full px-3 py-2 text-sm font-mono"
        />
      </SettingRow>
      {pending && (
        <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">This key could belong to several providers. Which one?</span>
          <select aria-label="Provider for pasted key" value={choice} onChange={(e) => setChoice(e.target.value as ProviderId)} className="px-2 py-1 text-sm">
            {PROVIDER_IDS.filter((id) => id !== 'ondevice').map((id) => (
              <option key={id} value={id}>{PROVIDERS[id].name}</option>
            ))}
          </select>
          <button onClick={() => add(choice, pending)} className="bg-primary text-primary-foreground px-3 py-1 rounded-md text-sm font-medium">
            Add
          </button>
          <button onClick={() => setPending('')} className="text-muted-foreground hover:text-foreground text-sm">Cancel</button>
        </div>
      )}
    </div>
  );
}

export default function ProvidersKeys() {
  const { preferences, updatePreferences, vault } = useStore();
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('open');
  const [open, setOpen] = useState<string | null>(() =>
    requested && (requested === 'nvidia' || (PROVIDER_IDS as string[]).includes(requested)) ? requested : null,
  );
  const [usage, setUsage] = useState(() => readKeyUsage());

  useEffect(() => {
    const refresh = () => setUsage(readKeyUsage());
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  return (
    <>
      <SectionHeader
        title="Providers & Keys"
        description="Keys stay in this browser and go straight to the provider. Nothing passes through skillDB servers (there are none)."
      />
      {vault.meta && !vault.unlocked ? (
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-3">
          <h3 className="font-medium">Keys are locked</h3>
          <p className="text-sm text-muted-foreground">Your keys are encrypted with the vault passphrase. Unlock to view, test or edit them.</p>
          <button onClick={() => void ensureVaultUnlocked()} className="bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium">
            Unlock
          </button>
        </div>
      ) : (
      <>
      <PasteKey onAdded={setOpen} />
      <div className="space-y-2">
        {PROVIDER_IDS.filter((id) => id !== 'ondevice').map((id) => (
          <ProviderCard key={id} id={id} open={open === id} onToggle={() => setOpen(open === id ? null : id)} usage={usage} />
        ))}
        <section className="bg-card border border-border rounded-xl shadow-sm px-5 py-4 flex items-center gap-3">
          <span className="font-medium">{PROVIDERS.ondevice.name}</span>
          <span className="ml-auto text-xs text-muted-foreground">no key needed</span>
          <Link to="/settings/on-device" className="text-sm font-medium text-foreground hover:underline">
            Manage on-device models
          </Link>
        </section>
        <section className="bg-card border border-border rounded-xl shadow-sm">
          <button onClick={() => setOpen(open === 'nvidia' ? null : 'nvidia')} aria-expanded={open === 'nvidia'} className="w-full flex items-center gap-3 px-5 py-4 text-left">
            <span className="font-medium">NVIDIA NIM</span>
            <span className="ml-auto text-xs text-muted-foreground">not callable from the browser</span>
            <ChevronDown size={16} className={`text-muted-foreground transition-transform ${open === 'nvidia' ? 'rotate-180' : ''}`} />
          </button>
          {open === 'nvidia' && (
            <div className="px-5 pb-5 border-t border-border pt-4">
              <NimCard />
            </div>
          )}
        </section>
      </div>
      <div className="bg-card border border-border rounded-xl p-5 shadow-sm mt-4">
        <SettingRow label="Monthly token warning" help="Per key. You get a warning when a key passes it; calls are never blocked. Empty turns it off." htmlFor="token-budget">
          <input
            id="token-budget"
            type="number"
            min={0}
            step={10000}
            value={preferences.monthlyTokenBudget ?? ''}
            onChange={(e) => updatePreferences({ monthlyTokenBudget: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="e.g. 500000"
            className="w-full px-3 py-2 text-sm"
          />
        </SettingRow>
      </div>
      </>
      )}
    </>
  );
}
