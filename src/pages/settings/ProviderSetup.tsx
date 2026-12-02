import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { classifyError } from '../../lib/ai/errors';
import { parseKeys } from '../../lib/ai/rotation';
import { localNetworkPermission, probeEndpoint, providerDef, type ProviderId } from '../../lib/ai/providers';

const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);

type ConnectionResult = { ok: boolean; text: string; models?: string[] };

async function testConnection(baseURL: string, key: string): Promise<ConnectionResult> {
  try {
    const models = await probeEndpoint(baseURL, key);
    return { ok: true, text: `Connected. ${models.length} model${models.length === 1 ? '' : 's'} available.`, models };
  } catch (err) {
    const kind = classifyError(err);
    if (kind === 'auth') return { ok: false, text: 'The server rejected the key.' };
    if (kind !== 'cors_blocked') return { ok: false, text: err instanceof Error ? err.message : 'Connection failed.' };
    if (isLocal(baseURL) && (await localNetworkPermission()) === 'denied') {
      return {
        ok: false,
        text: 'Your browser blocked local network access for this site. Click the icon left of the address bar, open Site settings, set Local network access to Allow, then reload.',
      };
    }
    return { ok: false, text: 'Could not reach the server. Check it is running and allows this site (CORS), using the steps above.' };
  }
}

export function ProviderSetup({ id }: { id: ProviderId }) {
  const { apiKeys, preferences, updatePreferences } = useStore();
  const def = providerDef(id);
  const baseURL = preferences.baseURLs?.[id] ?? def.baseURL;
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<ConnectionResult | null>(null);
  const [using, setUsing] = useState(false);

  const setBaseURL = (value: string) => updatePreferences({ baseURLs: { ...preferences.baseURLs, [id]: value } });

  const runTest = async () => {
    setTesting(true);
    setUsing(false);
    setResult(await testConnection(baseURL, parseKeys(apiKeys[id])[0]?.key ?? ''));
    setTesting(false);
  };

  const firstModel = result?.ok ? result.models?.[0] : undefined;

  const useModel = (model: string) => {
    updatePreferences({ aiProvider: id, aiModel: model });
    setUsing(true);
  };

  return (
    <div className="mb-6 space-y-4">
      <ol className="list-decimal pl-5 space-y-1 text-sm text-muted-foreground">
        {def.setupSteps.map((step) => (
          <li key={step}>
            {step.replace('{origin}', window.location.origin).split('`').map((part, i) =>
              i % 2 ? <code key={i} className="font-mono text-foreground select-all">{part}</code> : part,
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-4 text-sm">
        {def.keyUrl && (
          <a href={def.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            Get key <ExternalLink size={14} />
          </a>
        )}
        <a href={def.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          Docs <ExternalLink size={14} />
        </a>
        {def.freeTier && <span className="text-muted-foreground">{def.freeTier}</span>}
      </div>
      {def.editableBaseURL && (
        <div className="space-y-2">
          <label htmlFor={`base-url-${id}`} className="text-sm font-medium">Base URL</label>
          <div className="flex gap-2">
            <input
              id={`base-url-${id}`}
              type="url"
              value={baseURL}
              onChange={(e) => setBaseURL(e.target.value.trim())}
              placeholder="https://example.com/v1"
              className="flex-1 px-3 py-2 text-sm font-mono"
            />
            <button
              onClick={runTest}
              disabled={!baseURL || testing}
              className="inline-flex items-center gap-2 bg-muted hover:bg-accent px-3 py-2 rounded-md text-sm font-medium disabled:opacity-50"
            >
              {testing && <Loader2 size={14} className="animate-spin" />} Test connection
            </button>
          </div>
          {result && (
            <div className="flex flex-wrap items-center gap-3">
              <p role="status" className={`text-sm ${result.ok ? 'text-foreground' : 'text-destructive'}`}>{result.text}</p>
              {firstModel &&
                (using ? (
                  <span className="text-sm text-muted-foreground">Using {firstModel}</span>
                ) : (
                  <button
                    onClick={() => useModel(firstModel)}
                    className="bg-muted hover:bg-accent px-3 py-1.5 rounded-md text-sm font-medium"
                  >
                    Use this model
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function NimCard() {
  return (
    <div className="space-y-3 text-sm text-muted-foreground">
      <p>
        NVIDIA's hosted NIM API does not allow calls from web pages (no CORS headers), and skillDB has no server to relay
        them, so it cannot be used directly here.
      </p>
      <p className="font-medium text-foreground">Two ways to run the same kind of models:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <span className="text-foreground">OpenRouter</span>: serves many of the same open-weight models (Llama, Nemotron,
          Mistral and others) from other hosts. It is not NVIDIA's endpoint: NVIDIA credits and NVIDIA-only models do not carry over.
        </li>
        <li>
          <span className="text-foreground">Self-hosted NIM or a local proxy</span>: run NIM yourself (or a proxy in front of
          the hosted API) with CORS enabled, then add it under Custom endpoint with a base URL like{' '}
          <code className="font-mono">http://localhost:8000/v1</code>.
        </li>
      </ul>
    </div>
  );
}
