import { finishParse } from './extract';
import { textToLines } from './lines';
import { parseDocx } from './docx';
import { parsePdf } from './pdf';
import { ocrImages, ocrToParsed, renderPdfPages } from './ocr';
import type { ParseResumeFile, ParsedResume } from './types';

export { parsePdf, setPdfjs, applyLinks } from './pdf';
export { parseDocx } from './docx';
export { ocrImages, ocrToParsed, renderPdfPages } from './ocr';
export type * from './types';

/** Plain text or Markdown (paste, .txt, .md) -> the shared parse pipeline. */
export function parseText(text: string): ParsedResume {
  const plain = text.replace(/^#+\s*/gm, '').replace(/\*\*|__/g, '');
  return finishParse(textToLines(plain), 'text', { pages: 1, fonts: [], chars: plain.replace(/\s/g, '').length, columns: 1, lowTextPages: [] });
}

/** A PDF without a usable text layer (scan or image export) has to be read with OCR. */
export function needsOcr(parsed: ParsedResume): boolean {
  const { chars, pages, lowTextPages } = parsed.meta;
  return chars < 100 || (pages > 0 && lowTextPages.length >= pages);
}

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

export const parseResumeFile: ParseResumeFile = async (file, options = {}) => {
  const type = file.type.toLowerCase();
  const e = ext(file.name);
  if (type === 'application/pdf' || e === 'pdf') {
    const data = new Uint8Array(await file.arrayBuffer());
    const parsed = await parsePdf(data, options);
    if (!needsOcr(parsed)) return parsed;
    const pageNumbers = Array.from({ length: parsed.meta.pages }, (_, i) => i + 1);
    const text = await ocrImages(await renderPdfPages(data, pageNumbers), options);
    options.onProgress?.({ stage: 'extract', done: 0, total: 1 });
    const result = ocrToParsed(text, parsed.meta.pages, parsed.meta.lowTextPages);
    options.onProgress?.({ stage: 'extract', done: 1, total: 1 });
    return result;
  }
  if (type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || e === 'docx') return parseDocx(await file.arrayBuffer());
  if (type.startsWith('text/') || ['txt', 'md', 'markdown'].includes(e)) return parseText(await file.text());
  if (['image/png', 'image/jpeg', 'image/webp'].includes(type) || ['png', 'jpg', 'jpeg', 'webp'].includes(e)) {
    options.onProgress?.({ stage: 'read', done: 1, total: 1 });
    const text = await ocrImages([file], options);
    options.onProgress?.({ stage: 'extract', done: 0, total: 1 });
    const result = ocrToParsed(text, 1, [1]);
    options.onProgress?.({ stage: 'extract', done: 1, total: 1 });
    return result;
  }
  throw new Error(`Unsupported file type: ${file.name}`);
};
