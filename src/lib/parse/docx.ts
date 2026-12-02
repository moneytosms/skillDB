import { finishParse } from './extract';
import { textToLines } from './lines';
import type { ParsedResume } from './types';

const nonSpace = (s: string) => s.replace(/\s/g, '').length;

/** Word document -> raw text (mammoth, loaded on demand) -> the shared parse pipeline. Weight is unknown. */
export async function parseDocx(buf: ArrayBuffer): Promise<ParsedResume> {
  const mammoth = await import('mammoth');
  const { value } = await (mammoth.default ?? mammoth).extractRawText({ arrayBuffer: buf, buffer: buf } as { arrayBuffer: ArrayBuffer }); // browser build reads arrayBuffer, node build (tests) buffer
  const lines = textToLines(value);
  return finishParse(lines, 'docx', { pages: 1, fonts: [], chars: nonSpace(value), columns: 1, lowTextPages: [] });
}
