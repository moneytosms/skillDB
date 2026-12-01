import { finishParse } from './extract';
import { textToLines } from './lines';
import { parseDocx } from './docx';
import { parsePdf } from './pdf';
import type { ParseResumeFile, ParsedResume } from './types';

export { parsePdf, setPdfjs, applyLinks } from './pdf';
export { parseDocx } from './docx';
export type * from './types';

/** Plain text or Markdown (paste, .txt, .md) -> the shared parse pipeline. */
export function parseText(text: string): ParsedResume {
  const plain = text.replace(/^#+\s*/gm, '').replace(/\*\*|__/g, '');
  return finishParse(textToLines(plain), 'text', { pages: 1, fonts: [], chars: plain.replace(/\s/g, '').length, columns: 1, lowTextPages: [] });
}

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

export const parseResumeFile: ParseResumeFile = async (file, options = {}) => {
  const type = file.type.toLowerCase();
  const e = ext(file.name);
  if (type === 'application/pdf' || e === 'pdf') return parsePdf(new Uint8Array(await file.arrayBuffer()), options);
  if (type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || e === 'docx') return parseDocx(await file.arrayBuffer());
  if (type.startsWith('text/') || ['txt', 'md', 'markdown'].includes(e)) return parseText(await file.text());
  // OCR lands with #29.
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tif', 'tiff'].includes(e)) throw new Error('Image import needs OCR');
  throw new Error(`Unsupported file type: ${file.name}`);
};
