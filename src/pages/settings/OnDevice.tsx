import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { checkCapability, rateModel, type CapabilityReport, type Rating } from '../../lib/ondevice/capability';
import { isTaskEnabled, ONDEVICE_MODELS, type OnDeviceModel } from '../../lib/ondevice/models';
import { manager, type DownloadState } from '../../lib/ondevice/manager';
import { TASK_LABELS, TASKS } from '../../lib/ai/routing';
import { SectionHeader } from './SectionHeader';

const mb = (n: number) => `${Math.round(n)} MB`;

const RATING_LABEL: Record<Rating['level'], string> = { green: 'Ready', amber: 'Marginal', red: 'Unsupported' };

const STATUS_LABEL: Record<DownloadState, string> = {
  'not-downloaded': 'Not downloaded',
  downloading: 'Downloading',
  ready: 'Ready',
  unavailable: 'Unavailable in this browser',
};

function Summary({ cap, cacheBytes }: { cap?: CapabilityReport; cacheBytes?: number }) {
  if (!cap) return <p className="text-sm text-muted-foreground">Checking this browser...</p>;
  const { webgpu, deviceMemoryGB, storage } = cap;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
      <dt className="text-muted-foreground">WebGPU</dt>
      <dd>{webgpu.supported ? `Yes${webgpu.adapter ? `, ${webgpu.adapter}` : ''}` : 'No'}</dd>
      <dt className="text-muted-foreground">Device memory</dt>
      <dd>{deviceMemoryGB !== undefined ? `${deviceMemoryGB} GB` : 'Not reported by this browser'}</dd>
      <dt className="text-muted-foreground">Free storage</dt>
      <dd>{storage.freeMB !== undefined ? `${mb(storage.freeMB)} free` : 'Unknown'}</dd>
      <dt className="text-muted-foreground">Cached on this device</dt>
      <dd>{cacheBytes !== undefined ? mb(cacheBytes / (1024 * 1024)) : 'Checking...'}</dd>
    </dl>
  );
}

function ModelCard({ model, cap, onChanged }: { model: OnDeviceModel; cap?: CapabilityReport; onChanged: () => void }) {
  const rating: Rating | undefined = cap ? rateModel(model, cap) : undefined;
  const [state, setState] = useState<DownloadState>();
  const [progress, setProgress] = useState(0);
  const [asking, setAsking] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string>();
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    manager.state(model).then(setState, () => setState('unavailable'));
  }, [model]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const start = () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setState('downloading');
    setProgress(0);
    setError(undefined);
    manager
      .download(model, setProgress, controller.signal)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setError(e instanceof Error ? e.message : 'The download failed.');
      })
      .finally(() => {
        abortRef.current = null;
        refresh();
        onChanged();
      });
  };

  const remove = () => {
    setConfirmingDelete(false);
    setError(undefined);
    manager
      .remove(model)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not delete the model.'))
      .finally(() => {
        refresh();
        onChanged();
      });
  };

  const sizeLabel = model.sizeMB !== undefined ? `${model.sizeMB} MB` : 'Managed by Chrome';
  const downloadLabel = model.sizeMB !== undefined ? `Download (${model.sizeMB} MB)` : 'Download';
  const blocked = rating?.level === 'red';
  const percent = Math.round(progress * 100);

  return (
    <article className="bg-card border border-border rounded-xl shadow-sm p-5 space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{model.label}</h3>
          <p className="text-sm text-muted-foreground mt-0.5">{model.note}</p>
        </div>
        {rating && <span className="inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">{RATING_LABEL[rating.level]}</span>}
      </header>

      {rating && rating.reasons.length > 0 && (
        <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-0.5">
          {rating.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Size</dt>
        <dd>{sizeLabel}</dd>
        <dt className="text-muted-foreground">Status</dt>
        <dd>{state === 'downloading' ? `Downloading ${percent}%` : state ? STATUS_LABEL[state] : 'Checking...'}</dd>
      </dl>

      {state === 'downloading' && (
        <div className="space-y-2">
          <div role="progressbar" aria-label={`Download progress for ${model.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
          </div>
          <button onClick={() => abortRef.current?.abort()} className="px-3 py-1.5 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors">
            Cancel
          </button>
        </div>
      )}

      {state === 'not-downloaded' && (
        <div className="space-y-2">
          <button
            onClick={() => setAsking(true)}
            disabled={blocked || !rating}
            className="px-3 py-1.5 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors"
          >
            {downloadLabel}
          </button>
          {blocked && <p className="text-xs text-muted-foreground">This browser cannot run the model, so the download is turned off.</p>}
        </div>
      )}

      {state === 'ready' && (
        <button onClick={() => setConfirmingDelete(true)} className="px-3 py-1.5 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors">
          Delete from this device
        </button>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="space-y-1.5">
        <h4 className="text-sm font-medium">Enabled tasks</h4>
        <ul className="text-sm text-muted-foreground space-y-0.5">
          {TASKS.map((task) => (
            <li key={task}>{`${TASK_LABELS[task]}: ${isTaskEnabled(model.id, task) ? 'on' : 'off'}`}</li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Tasks switch on only when they pass the on-device eval (docs/ondevice-eval.md).</p>
      </div>

      <ConfirmDialog
        open={asking}
        title={`Download ${model.label}?`}
        message={
          model.runtime === 'transformers'
            ? `This downloads about ${model.sizeMB} MB of model files from huggingface.co. It needs at least ${model.sizeMB} MB of free disk space. Once downloaded, the model runs on this device.`
            : 'Chrome downloads and manages this model. It needs about 22 GB of free disk space.'
        }
        confirmLabel="Download"
        onConfirm={() => {
          setAsking(false);
          start();
        }}
        onCancel={() => setAsking(false)}
      />

      <ConfirmDialog
        open={confirmingDelete}
        title={`Delete ${model.label}?`}
        message={model.runtime === 'transformers' ? 'This removes the downloaded model files from this device. You can download them again later.' : 'Chrome manages this model. Remove it at chrome://on-device-internals.'}
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
        onCancel={() => setConfirmingDelete(false)}
      />
    </article>
  );
}

export default function OnDevice() {
  const [cap, setCap] = useState<CapabilityReport>();
  const [cacheBytes, setCacheBytes] = useState<number>();

  const refreshCache = useCallback(() => {
    manager.cacheBytes().then(setCacheBytes, () => setCacheBytes(0));
  }, []);

  useEffect(() => {
    let live = true;
    checkCapability().then((r) => {
      if (live) setCap(r);
    });
    refreshCache();
    return () => {
      live = false;
    };
  }, [refreshCache]);

  return (
    <>
      <SectionHeader
        title="On-device (Beta)"
        description={
          <>
            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground mr-2 align-middle">Beta</span>
            Runs a small model in your browser. No key, nothing leaves the device. Weights download from Hugging Face.
          </>
        }
      />

      <div className="bg-card border border-border rounded-xl shadow-sm p-5 mb-6 space-y-4">
        {cap && !cap.webgpu.supported && <p className="text-sm">Not available in this browser. The rest of skillDB works as usual.</p>}
        <Summary cap={cap} cacheBytes={cacheBytes} />
      </div>

      <div className="space-y-4">
        {ONDEVICE_MODELS.map((model) => (
          <ModelCard key={model.id} model={model} cap={cap} onChanged={refreshCache} />
        ))}
      </div>
    </>
  );
}
