// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { needsOcr, parsePdf, setPdfjs } from './index';
import { ocrImages, ocrToParsed } from './ocr';
import type { ParseProgress } from './types';

const fixtures = fileURLToPath(new URL('./fixtures/ocr', import.meta.url));

beforeAll(() => setPdfjs(pdfjs));

describe('ocr fallback', () => {
  it('reads name and email from the scanned page image', { timeout: 60_000 }, async () => {
    const png = new Uint8Array(readFileSync(`${fixtures}/scanned.png`));
    const progress: ParseProgress[] = [];
    const text = await ocrImages([png], {
      onProgress: (p) => progress.push(p),
      workerOptions: { langPath: fixtures, gzip: true, cacheMethod: 'none' },
    });
    const parsed = ocrToParsed(text, 1, [1]);
    expect(parsed.source).toBe('ocr');
    expect(parsed.profile.personalInfo.name).toBe('Priya Raman');
    expect(parsed.profile.personalInfo.email).toBe('priya.raman@example.com');
    expect(parsed.flags.some((f) => f.id === 'ocr-used' && f.severity === 'warn')).toBe(true);
    expect(progress.some((p) => p.stage === 'ocr')).toBe(true);
  });

  it('flags the image-only scanned pdf for ocr', async () => {
    const parsed = await parsePdf(new Uint8Array(readFileSync(`${fixtures}/scanned.pdf`)));
    expect(parsed.meta.chars).toBeLessThan(100);
    expect(parsed.meta.lowTextPages).toEqual([1]);
    expect(needsOcr(parsed)).toBe(true);
  });

  it('does not ask for ocr when the pdf has a text layer', () => {
    const parsed = ocrToParsed('Jane Doe\njane@example.com\n' + 'Built things that worked well. '.repeat(10), 1, []);
    expect(needsOcr({ ...parsed, meta: { ...parsed.meta, chars: 400, lowTextPages: [] } })).toBe(false);
  });
});
