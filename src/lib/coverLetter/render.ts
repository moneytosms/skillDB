import { renderPdf, renderSvg } from '../render';
import { DEFAULT_OPTIONS } from '../render/options';
import { mergeFields, type MergeField } from './merge';
import { COVER_LETTER_SOURCE } from './template';

export type CoverLetterContext = Partial<Record<MergeField, string>>;

/** Data the cover letter template reads from /data.json. Paragraphs are split on blank lines. */
export function buildLetterData(body: string, ctx: CoverLetterContext) {
  const merged = mergeFields(body, ctx);
  return {
    sender: {
      name: ctx.name ?? '',
      email: ctx.email ?? '',
      phone: ctx.phone ?? '',
      location: ctx.location ?? '',
    },
    company: ctx.company ?? '',
    role: ctx.role ?? '',
    date: ctx.date ?? '',
    paragraphs: merged
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
  };
}

export const coverLetterPdf = (letter: { body: string }, ctx: CoverLetterContext): Promise<Uint8Array> =>
  renderPdf(COVER_LETTER_SOURCE, buildLetterData(letter.body, ctx), DEFAULT_OPTIONS);

export const coverLetterSvg = (letter: { body: string }, ctx: CoverLetterContext) =>
  renderSvg(COVER_LETTER_SOURCE, buildLetterData(letter.body, ctx), DEFAULT_OPTIONS);
