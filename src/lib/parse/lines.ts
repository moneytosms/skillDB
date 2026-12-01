import type { TextLine } from './types';

/** One pdf.js text item, y already converted to "from page top". */
export type RawItem = {
  str: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  bold: boolean;
  hasEOL: boolean;
};

/** A run of same-weight text inside a line; lets extractors split "Role Company" by style. */
export type LinePart = { text: string; bold: boolean; x: number };

/** TextLine plus internal layout detail. `parts`/`right` are stripped before results leave the parser. */
export type RichLine = TextLine & { parts: LinePart[]; right: number };

const joinItems = (items: RawItem[]) => {
  let text = '';
  const parts: LinePart[] = [];
  let prev: RawItem | null = null;
  for (const it of items) {
    const gap = prev ? it.x - (prev.x + prev.width) : 0;
    const sep = prev && gap > 0.25 * Math.max(it.height, prev.height, 1) && !/\s$/.test(text) && !/^\s/.test(it.str) ? ' ' : '';
    text += sep + it.str;
    const last = parts[parts.length - 1];
    if (last && last.bold === it.bold) last.text += sep + it.str;
    else if (it.str.trim()) parts.push({ text: it.str, bold: it.bold, x: it.x });
    else if (last) last.text += it.str;
    prev = it;
  }
  return { text: text.replace(/\s+/g, ' ').trim(), parts: parts.map((p) => ({ ...p, text: p.text.replace(/\s+/g, ' ').trim() })).filter((p) => p.text) };
};

/**
 * pdf.js items -> visual lines, keeping pdf.js stream order (that is what an ATS reads).
 * An item joins the current line when it is on the same page and baseline (within 2pt or a quarter
 * of the font size); a hasEOL item ends the line. Items inside a line are sorted by x.
 */
export function itemsToLines(items: RawItem[]): RichLine[] {
  const groups: RawItem[][] = [];
  let cur: RawItem[] = [];
  let closed = true;
  for (const it of items) {
    if (!it.str && !it.hasEOL) continue;
    const ref = cur[0];
    const same = !closed && ref && ref.page === it.page && Math.abs(ref.y - it.y) <= Math.max(2, 0.25 * Math.max(ref.height, it.height));
    if (it.str) {
      if (!same) {
        if (cur.length) groups.push(cur);
        cur = [];
      }
      cur.push(it);
      closed = false;
    }
    if (it.hasEOL) closed = true;
  }
  if (cur.length) groups.push(cur);

  const lines: RichLine[] = [];
  for (const g of groups) {
    const sorted = [...g].sort((a, b) => a.x - b.x);
    const { text, parts } = joinItems(sorted);
    if (!text) continue;
    const visible = sorted.filter((i) => i.str.trim());
    lines.push({
      text,
      parts,
      page: g[0].page,
      x: sorted[0].x,
      y: g[0].y,
      height: Math.max(...g.map((i) => i.height)),
      bold: visible.length > 0 && visible.every((i) => i.bold),
      right: Math.max(...g.map((i) => i.x + i.width)),
    });
  }
  return lines;
}

/**
 * Estimates 1 or 2 columns: a page is two-column when many lines start well right of the
 * page's left text edge (> 40% of the page width). Single header rows on the right do not count.
 */
export function detectColumns(lines: TextLine[], pageWidths: number[]): number {
  for (let p = 1; p <= pageWidths.length; p++) {
    const width = pageWidths[p - 1];
    const own = lines.filter((l) => l.page === p && l.text.length >= 3);
    if (own.length < 8) continue;
    const right = own.filter((l) => l.x > 0.4 * width);
    if (right.length >= 5 && right.length >= 0.2 * own.length) return 2;
  }
  return 1;
}

/** Plain text (DOCX, paste, OCR) -> lines with unknown position and weight. */
export function textToLines(text: string): RichLine[] {
  return text
    .split(/\r?\n/)
    .map((t) => t.replace(/[  ]+/g, ' ').trim())
    .filter(Boolean)
    .map((t) => ({ text: t, parts: [{ text: t, bold: false, x: 0 }], page: 1, x: 0, y: 0, height: 0, bold: false, right: 0 }));
}

/** Drops internal fields so callers only see the TextLine contract. */
export const publicLines = (lines: RichLine[]): TextLine[] => lines.map(({ text, page, x, y, height, bold }) => ({ text, page, x, y, height, bold }));
