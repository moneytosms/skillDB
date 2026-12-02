import { finishParse } from './extract';
import { detectColumns, itemsToLines, type RawItem } from './lines';
import type { ParseOptions, ParsedResume } from './types';

type Pdfjs = typeof import('pdfjs-dist/build/pdf.mjs');

let loader: Promise<Pdfjs> | null = null;

/** Overrides the pdf.js module (node tests pass `pdfjs-dist/legacy/build/pdf.mjs`). */
export function setPdfjs(mod: unknown) {
  loader = Promise.resolve(mod as Pdfjs);
}

// Browser default: loaded on first use so pdf.js stays out of the initial bundle.
const loadPdfjs = () =>
  (loader ??= (async () => {
    const [mod, worker] = await Promise.all([import('pdfjs-dist/build/pdf.mjs'), import('pdfjs-dist/build/pdf.worker.mjs?url')]);
    mod.GlobalWorkerOptions.workerSrc = worker.default;
    return mod;
  })());

export type PdfLink = { rect: number[]; url: string };

/**
 * Text drawn inside a Link annotation (rect +-5pt horizontally, PDF coordinates) becomes the link URL, so
 * "LinkedIn" reads as the real address. Consecutive identical URLs collapse into one.
 */
export function applyLinks<T extends { str: string; x: number; y: number; height?: number }>(items: T[], links: PdfLink[]): T[] {
  const out: T[] = [];
  let lastUrl = '';
  for (const it of items) {
    // x uses the 5pt tolerance; y uses the text's vertical centre so stacked contact lines
    // right above or below a link are not swallowed by it.
    const mid = it.y + 0.35 * (it.height ?? 0);
    const link = links.find(({ rect }) => rect?.length >= 4 && it.x >= rect[0] - 5 && it.x <= rect[2] + 5 && mid >= rect[1] - 1 && mid <= rect[3] + 1);
    if (link && it.str.trim()) {
      if (link.url === lastUrl) {
        out.push({ ...it, str: '' });
        continue;
      }
      lastUrl = link.url;
      out.push({ ...it, str: link.url });
      continue;
    }
    if (it.str.trim()) lastUrl = '';
    out.push(it);
  }
  return out;
}

const stripSubset = (name: string) => name.replace(/^[A-Z]{6}\+/, '');
const nonSpace = (s: string) => s.replace(/\s/g, '').length;

export async function parsePdf(data: Uint8Array, opts: ParseOptions = {}): Promise<ParsedResume> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: data.slice(), fontExtraProperties: true });
  const doc = await task.promise;
  try {
    const total = doc.numPages;
    const items: RawItem[] = [];
    const fonts = new Set<string>();
    const pageWidths: number[] = [];
    const lowTextPages: number[] = [];
    let chars = 0;
    for (let p = 1; p <= total; p++) {
      if (opts.signal?.aborted) throw new DOMException('Parsing cancelled', 'AbortError');
      const page = await doc.getPage(p);
      const { width, height } = page.getViewport({ scale: 1 });
      pageWidths.push(width);
      const content = await page.getTextContent();
      await page.getOperatorList(); // resolves fonts into commonObjs
      const annotations = await page.getAnnotations();
      const links: PdfLink[] = annotations.filter((a: any) => a.subtype === 'Link' && !!a.url).map((a: any) => ({ rect: a.rect, url: a.url }));

      const fontNames = new Map<string, string>();
      const realName = (id: string) => {
        if (!fontNames.has(id)) {
          let name = '';
          try {
            name = stripSubset(String((page.commonObjs.get(id) as { name?: string } | null)?.name ?? ''));
          } catch {
            name = '';
          }
          fontNames.set(id, name);
          if (name) fonts.add(name);
        }
        return fontNames.get(id)!;
      };

      const raw = (content.items as any[])
        .filter((i) => 'str' in i && Array.isArray(i.transform))
        .map((i) => ({ str: String(i.str), x: i.transform[4] as number, y: i.transform[5] as number, width: i.width as number, height: (i.height as number) || Math.abs(i.transform[3]), fontName: String(i.fontName ?? ''), hasEOL: !!i.hasEOL }));
      const pageChars = raw.reduce((n, i) => n + nonSpace(i.str), 0);
      chars += pageChars;
      if (pageChars < 50) lowTextPages.push(p);
      for (const i of applyLinks(raw, links)) {
        items.push({ str: i.str, page: p, x: i.x, y: height - i.y, width: i.width, height: i.height, bold: /bold|black|heavy/i.test(realName(i.fontName)), hasEOL: i.hasEOL });
      }
      page.cleanup();
      opts.onProgress?.({ stage: 'read', done: p, total });
    }
    const lines = itemsToLines(items);
    return finishParse(lines, 'pdf', {
      pages: total,
      fonts: [...fonts],
      chars,
      columns: detectColumns(lines, pageWidths),
      lowTextPages,
    });
  } finally {
    void task.destroy();
  }
}
