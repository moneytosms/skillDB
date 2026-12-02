import { useEffect, useRef, useState } from 'react';
import { Button } from '@/src/components/ui/button';
import { ONDEVICE_MODELS, onDeviceModel, type OnDeviceModel } from '../lib/ondevice/models';
import { evalCases } from '../lib/ondevice/eval/fixtures';
import { runEval, type EvalRun } from '../lib/ondevice/eval/runner';

declare global {
  interface Window {
    __ondeviceEval?: { run: (modelId: string) => Promise<EvalRun> };
  }
}

/** Creates the model without downloading anything. The download happens in loadModel. */
async function buildModel(m: OnDeviceModel) {
  if (m.runtime === 'transformers') {
    const { transformersJS } = await import('@browser-ai/transformers-js');
    const worker = new Worker(new URL('../lib/ondevice/worker.ts', import.meta.url), { type: 'module' });
    return transformersJS(m.repo ?? '', { device: 'webgpu', dtype: m.dtype, worker });
  }
  const { browserAI } = await import('@browser-ai/core');
  return browserAI.chat('text');
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const yesNo = (x: boolean) => (x ? 'yes' : 'no');

function buildReport(run: EvalRun): string {
  const s = run.summary;
  return [
    `# On-device eval: ${run.model}`,
    '',
    `Started: ${run.startedAt}`,
    `Loaded: ${yesNo(run.loaded)} (${Math.round(run.loadMs)} ms)`,
    '',
    '| Metric | Value |',
    '| --- | --- |',
    `| Valid JSON | ${pct(s.validJsonRate)} |`,
    `| Schema valid | ${pct(s.schemaValidRate)} |`,
    `| Mean accuracy | ${pct(s.meanAccuracy)} |`,
    `| Median tokens/s | ${s.tokensPerSecond.toFixed(1)} |`,
    '',
    '| Case | Valid JSON | Schema | Accuracy | Attempts | ms | Error |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...run.results.map(
      (r) =>
        `| ${r.id} | ${yesNo(r.validJson)} | ${yesNo(r.schemaValid)} | ${pct(r.accuracy)} | ${r.attempts} | ${Math.round(r.ms)} | ${(r.error ?? '').replace(/\|/g, '/')} |`,
    ),
    '',
    '## Proposed thresholds',
    ...Object.entries(run.proposed).map(([task, on]) => `- ${task}: ${on ? 'enable' : 'disable'}`),
    '',
  ].join('\n');
}

export default function OnDeviceEval() {
  const [modelId, setModelId] = useState(ONDEVICE_MODELS[0].id);
  const [consent, setConsent] = useState(false);
  const [support, setSupport] = useState<Partial<Record<OnDeviceModel['runtime'], boolean>>>({});
  const [running, setRunning] = useState(false);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [run, setRun] = useState<EvalRun | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const consentRef = useRef(false);

  const model = onDeviceModel(modelId) ?? ONDEVICE_MODELS[0];

  useEffect(() => {
    let alive = true;
    (async () => {
      const t = await import('@browser-ai/transformers-js');
      const b = await import('@browser-ai/core');
      if (alive) setSupport({ transformers: t.doesBrowserSupportTransformersJS(), 'prompt-api': b.doesBrowserSupportBrowserAI() });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Console entry point. Same consent gate as the button, so nothing downloads without the checkbox.
  useEffect(() => {
    window.__ondeviceEval = {
      run: (id: string) => {
        if (!consentRef.current) return Promise.reject(new Error('Tick the download checkbox on this page first.'));
        return execute(id);
      },
    };
    return () => {
      delete window.__ondeviceEval;
    };
  }, []);

  async function execute(id: string): Promise<EvalRun> {
    const m = onDeviceModel(id);
    if (!m) throw new Error(`Unknown model: ${id}`);
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError('');
    setRun(null);
    setCopied('');
    setLoadPct(null);
    setProgress({ done: 0, total: evalCases().length });
    try {
      const built = await buildModel(m);
      const loadModel = async () => {
        if (m.runtime === 'prompt-api' && 'availability' in built && (await built.availability()) === 'unavailable') {
          throw new Error('Gemini Nano is unavailable in this browser.');
        }
        setLoadPct(0);
        await built.createSessionWithProgress((f) => setLoadPct(f));
        setLoadPct(null);
      };
      const result = await runEval({
        model: m.id,
        loadModel,
        modelFactory: async () => built,
        onProgress: (done, total) => setProgress({ done, total }),
        signal: controller.signal,
      });
      setRun(result);
      return result;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      throw e;
    } finally {
      abortRef.current = null;
      setRunning(false);
      setLoadPct(null);
    }
  }

  const copy = async (kind: 'json' | 'report', text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
  };

  const supported = support[model.runtime] === true;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">On-device extraction eval</h1>
        <p className="text-sm text-muted-foreground">Dev only. Runs the sample profiles through a local model and scores the JSON it returns.</p>
      </header>

      <section className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
        <label className="block text-sm">
          Model
          <select className="ml-2" value={model.id} onChange={(e) => setModelId(e.target.value)} disabled={running}>
            {ONDEVICE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">{model.note}</p>
        <p className="text-sm text-muted-foreground">
          {support[model.runtime] === undefined ? 'Checking browser support...' : supported ? 'This browser supports the model.' : 'This browser does not support the model.'}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={consent}
            disabled={running}
            onChange={(e) => {
              consentRef.current = e.target.checked;
              setConsent(e.target.checked);
            }}
          />
          I understand this downloads the model weights ({model.sizeMB ? `about ${model.sizeMB} MB` : 'managed by Chrome'}) to this browser.
        </label>
        <div className="flex gap-2">
          <Button onClick={() => void execute(model.id).catch(() => undefined)} disabled={!consent || running || !supported}>
            Run eval
          </Button>
          {running && (
            <Button variant="outline" onClick={() => abortRef.current?.abort()}>
              Cancel
            </Button>
          )}
        </div>
        {running && (
          <p className="text-sm text-muted-foreground" role="status">
            {loadPct !== null ? `Loading model: ${pct(loadPct)}` : `Case ${progress.done} of ${progress.total}`}
          </p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </section>

      {run && (
        <section className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap gap-6 text-sm">
            <span>Valid JSON: {pct(run.summary.validJsonRate)}</span>
            <span>Schema valid: {pct(run.summary.schemaValidRate)}</span>
            <span>Mean accuracy: {pct(run.summary.meanAccuracy)}</span>
            <span>Median tokens/s: {run.summary.tokensPerSecond.toFixed(1)}</span>
            <span>Load: {Math.round(run.loadMs)} ms</span>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">Case</th>
                <th className="py-2 pr-4 font-medium">Valid JSON</th>
                <th className="py-2 pr-4 font-medium">Schema</th>
                <th className="py-2 pr-4 font-medium">Accuracy</th>
                <th className="py-2 pr-4 font-medium">Attempts</th>
                <th className="py-2 pr-4 font-medium">ms</th>
                <th className="py-2 font-medium">Error</th>
              </tr>
            </thead>
            <tbody>
              {run.results.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="py-2 pr-4">{r.id}</td>
                  <td className="py-2 pr-4">{yesNo(r.validJson)}</td>
                  <td className="py-2 pr-4">{yesNo(r.schemaValid)}</td>
                  <td className="py-2 pr-4">{pct(r.accuracy)}</td>
                  <td className="py-2 pr-4">{r.attempts}</td>
                  <td className="py-2 pr-4">{Math.round(r.ms)}</td>
                  <td className="py-2">{r.error ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-sm">
            Proposed:{' '}
            {Object.entries(run.proposed)
              .map(([task, on]) => `${task} ${on ? 'on' : 'off'}`)
              .join(', ')}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void copy('json', JSON.stringify(run, null, 2))}>
              Copy JSON
            </Button>
            <Button variant="outline" onClick={() => void copy('report', buildReport(run))}>
              Copy report
            </Button>
            {copied && <span className="text-sm text-muted-foreground">Copied {copied}.</span>}
          </div>
        </section>
      )}
    </div>
  );
}
