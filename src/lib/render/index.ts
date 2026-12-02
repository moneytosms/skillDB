// Main-thread client for the Typst worker. The worker (and its wasm) loads on the first render call.
import type { Diagnostic } from './core';
import type { RenderOptions } from './options';

export type RenderRequest = { id: number; source: string; data: unknown; options: RenderOptions; format: 'svg' | 'pdf' };
export type RenderResponse =
  | { id: number; ok: true; svg?: string; pdf?: Uint8Array; ms: number }
  | { id: number; ok: false; error: string; diagnostics: Diagnostic[] };

export class RenderError extends Error {
  constructor(message: string, public diagnostics: Diagnostic[]) {
    super(message);
  }
}

let worker: Worker | undefined;
let seq = 0;
const pending = new Map<number, (r: RenderResponse) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<RenderResponse>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
    // Worker failed to load (offline, CDN blocked): fail every waiting render instead of hanging.
    worker.onerror = (e) => {
      e.preventDefault();
      for (const [id, resolve] of pending) resolve({ id, ok: false, error: `PDF engine failed to load: ${e.message || 'network error'}`, diagnostics: [] });
      pending.clear();
      worker?.terminate();
      worker = undefined;
    };
  }
  return worker;
}

async function render(req: Omit<RenderRequest, 'id'>) {
  const id = ++seq;
  const res = await new Promise<RenderResponse>((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ ...req, id });
  });
  if ('error' in res) throw new RenderError(res.error, res.diagnostics);
  return res;
}

export const renderSvg = async (source: string, data: unknown, options: RenderOptions) => {
  const r = await render({ source, data, options, format: 'svg' });
  return { svg: r.svg!, ms: r.ms };
};

export const renderPdf = async (source: string, data: unknown, options: RenderOptions) =>
  (await render({ source, data, options, format: 'pdf' })).pdf!;
