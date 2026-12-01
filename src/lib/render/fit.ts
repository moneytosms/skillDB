import type { RenderOptions } from './options';

// Shrink order: line spacing, then margins, then font size, each down to a readable floor.
const STEPS: { key: 'leading' | 'margin' | 'fontSize'; min: number; step: number }[] = [
  { key: 'leading', min: 0.4, step: 0.05 },
  { key: 'margin', min: 0.4, step: 0.1 },
  { key: 'fontSize', min: 9, step: 0.5 },
];

const round = (n: number) => Math.round(n * 100) / 100;

/** Returns tightened options that fit on one page, or the original options with fits=false. */
export async function fitToOnePage(options: RenderOptions, pagesOf: (o: RenderOptions) => Promise<number>) {
  let o = options;
  if ((await pagesOf(o)) <= 1) return { options: o, fits: true };
  for (const { key, min, step } of STEPS) {
    while (round(o[key] - step) >= min) {
      o = { ...o, [key]: round(o[key] - step) };
      if ((await pagesOf(o)) <= 1) return { options: o, fits: true };
    }
  }
  return { options, fits: false };
}

/** The longest bullet points and descriptions: the first things to cut when a resume overflows. */
export function longestItems(data: any, n = 3): string[] {
  const texts: string[] = [
    ...(Array.isArray(data?.experience) ? data.experience.flatMap((e: any) => (Array.isArray(e?.description) ? e.description : [])) : []),
    ...(Array.isArray(data?.projects) ? data.projects.map((p: any) => p?.description) : []),
  ].filter((t): t is string => typeof t === 'string' && t.length > 0);
  return texts.sort((a, b) => b.length - a.length).slice(0, n);
}
