import type { ExtractedProfile } from '../../ai/schemas';
import type { ProfileData } from '../../../store/useStore';

export type CaseResult = {
  id: string;
  validJson: boolean;
  schemaValid: boolean;
  /** 0..1. Invalid output scores 0. */
  accuracy: number;
  fields?: Record<string, boolean>;
  ms: number;
  outputTokens: number;
  tokensPerSecond: number;
  attempts: number;
  raw: string;
  error?: string;
};

export type LoadInfo = { ms: number; loaded: boolean };

export type Summary = {
  validJsonRate: number;
  schemaValidRate: number;
  meanAccuracy: number;
  /** Median over cases that reported a token count. */
  tokensPerSecond: number;
  loadMs: number;
  loaded: boolean;
  casesWithOutput: number;
  perCase: CaseResult[];
};

/** Lowercase and drop everything but letters and digits, so punctuation differences do not count. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const digits = (s: string) => s.replace(/\D/g, '');

/** Scores extracted output against the expected profile. Only fields the expected profile fills in are counted. */
export function scoreExtraction(expected: ProfileData, got: ExtractedProfile): { fields: Record<string, boolean>; accuracy: number } {
  const fields: Record<string, boolean> = {};
  const check = (key: string, ok: boolean) => {
    fields[key] = ok;
  };

  const ei = expected.personalInfo;
  const gi = got.personalInfo;
  const scalars: [string, string, string][] = [
    ['name', ei.name, gi.name],
    ['email', ei.email, gi.email],
    ['phone', ei.phone, gi.phone],
    ['location', ei.location, gi.location],
    ['linkedin', ei.linkedin, gi.linkedin],
    ['github', ei.github, gi.github],
  ];
  for (const [key, want, have] of scalars) {
    if (!want) continue;
    check(`personalInfo.${key}`, key === 'phone' ? digits(want) === digits(have) : norm(want) === norm(have));
  }

  expected.experience.forEach((e, i) => {
    const g = got.experience[i];
    check(`experience.${i}.company`, !!g && norm(e.company) === norm(g.company));
    check(`experience.${i}.role`, !!g && norm(e.role) === norm(g.role));
  });

  expected.education.forEach((e, i) => {
    const g = got.education[i];
    check(`education.${i}.institution`, !!g && norm(e.institution) === norm(g.institution));
    check(`education.${i}.degree`, !!g && norm(e.degree) === norm(g.degree));
  });

  expected.projects.forEach((p, i) => {
    check(`projects.${i}.name`, !!got.projects[i] && norm(p.name) === norm(got.projects[i].name));
  });

  expected.skills.forEach((s, i) => {
    const have = new Set(got.skills[i]?.items.map(norm) ?? []);
    check(`skills.${i}.items`, s.items.every((item) => have.has(norm(item))));
  });

  const keys = Object.keys(fields);
  const passed = keys.filter((k) => fields[k]).length;
  return { fields, accuracy: keys.length === 0 ? 0 : passed / keys.length };
}

const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function summarize(results: CaseResult[], load?: LoadInfo): Summary {
  const rate = (pick: (r: CaseResult) => boolean) => (results.length === 0 ? 0 : results.filter(pick).length / results.length);
  return {
    validJsonRate: rate((r) => r.validJson),
    schemaValidRate: rate((r) => r.schemaValid),
    meanAccuracy: mean(results.map((r) => r.accuracy)),
    tokensPerSecond: median(results.filter((r) => r.outputTokens > 0 && r.tokensPerSecond > 0).map((r) => r.tokensPerSecond)),
    loadMs: load?.ms ?? 0,
    loaded: load?.loaded ?? false,
    casesWithOutput: results.filter((r) => r.raw.trim().length > 0).length,
    perCase: results,
  };
}

/** Task enablement thresholds. Compared with >=, so the exact boundary passes. */
export function proposeThresholds(summary: Summary): Record<'extract' | 'chat' | 'rewrite', boolean> {
  const generation = summary.loaded && summary.casesWithOutput >= 1 && summary.tokensPerSecond >= 5;
  return {
    extract: summary.schemaValidRate >= 0.9 && summary.meanAccuracy >= 0.8,
    chat: generation,
    rewrite: generation,
  };
}
