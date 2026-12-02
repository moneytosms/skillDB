import { finishParse } from './extract';
import { textToLines } from './lines';
import type { ParseOptions, ParsedResume } from './types';

export type OcrImage = Blob | HTMLCanvasElement | OffscreenCanvas | Uint8Array;

const cancelled = () => new DOMException('Parsing cancelled', 'AbortError');

/** Reads each image with tesseract.js (loaded on demand) and joins the page texts in order. */
export async function ocrImages(images: OcrImage[], opts: ParseOptions & { workerOptions?: object } = {}): Promise<string> {
  const { signal, onProgress, workerOptions } = opts;
  if (signal?.aborted) throw cancelled();
  const { createWorker } = await import('tesseract.js');
  const total = images.length;
  let page = 0;
  const worker = await createWorker('eng', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.({ stage: 'ocr', done: page + m.progress, total });
    },
    ...workerOptions,
  });
  let onAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(cancelled());
  });
  aborted.catch(() => {});
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const texts: string[] = [];
    for (page = 0; page < total; page++) {
      if (signal?.aborted) throw cancelled();
      const { data } = await Promise.race([worker.recognize(images[page] as Parameters<typeof worker.recognize>[0]), aborted]);
      texts.push(data.text);
      onProgress?.({ stage: 'ocr', done: page + 1, total });
    }
    return texts.join('\n');
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await worker.terminate();
  }
}

type Pdfjs = typeof import('pdfjs-dist/build/pdf.mjs');
let pdfjsLoader: Promise<Pdfjs> | null = null;

// Same lazy loader as pdf.ts (not exported there), so pdf.js stays out of the initial bundle.
const loadPdfjs = () =>
  (pdfjsLoader ??= (async () => {
    const [mod, worker] = await Promise.all([import('pdfjs-dist/build/pdf.mjs'), import('pdfjs-dist/build/pdf.worker.mjs?url')]);
    mod.GlobalWorkerOptions.workerSrc = worker.default;
    return mod;
  })());

/** Browser only: draws the given 1-based pages to canvases at scale 2 for OCR. */
export async function renderPdfPages(data: Uint8Array, pages: number[]): Promise<(OffscreenCanvas | HTMLCanvasElement)[]> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: data.slice() });
  const doc = await task.promise;
  try {
    const out: (OffscreenCanvas | HTMLCanvasElement)[] = [];
    for (const p of pages) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
      page.cleanup();
      out.push(canvas);
    }
    return out;
  } finally {
    void task.destroy();
  }
}

/** OCR text -> the shared parse pipeline, marked as OCR so the user checks every field. */
export function ocrToParsed(text: string, pages = 1, lowTextPages: number[] = []): ParsedResume {
  const parsed = finishParse(textToLines(text), 'ocr', { pages, fonts: [], chars: text.replace(/\s/g, '').length, columns: 1, lowTextPages });
  parsed.flags.push({ id: 'ocr-used', severity: 'warn', message: 'Text was read with OCR. Check every field.' });
  return parsed;
}
