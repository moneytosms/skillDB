import type { AtsBand, AtsGroupId } from './types';

/** Points per group (v1). No JD -> 'jd' is dropped and the rest is rescaled to 100. */
export const GROUP_MAX: Record<AtsGroupId, number> = { parse: 30, jd: 35, content: 25, format: 10 };

export const GROUP_LABELS: Record<AtsGroupId, string> = {
  parse: 'Parsing',
  jd: 'Job match',
  content: 'Content',
  format: 'Format',
};

/** Parsing checks, sum = GROUP_MAX.parse. */
export const PARSE_POINTS = {
  text: 6,
  headings: 5,
  name: 2,
  email: 2,
  phone: 2,
  dates: 4,
  columns: 4,
  images: 2,
  fileType: 3,
} as const;

/** Job description checks, sum = GROUP_MAX.jd. */
export const JD_POINTS = {
  skills: 22,
  title: 6,
  education: 4,
  soft: 3,
} as const;

/** Content checks, sum = GROUP_MAX.content. */
export const CONTENT_POINTS = {
  metric: 6,
  verb: 4,
  length: 3,
  buzzword: 2,
  firstPerson: 2,
  passive: 2,
  tense: 3,
  repetition: 3,
} as const;

/** Format checks, sum = GROUP_MAX.format. */
export const FORMAT_POINTS = {
  pages: 3,
  fonts: 2,
  dateFormat: 2,
  length: 3,
} as const;

/** Highest band whose `min` the score reaches. */
export const BANDS: { min: number; band: AtsBand }[] = [
  { min: 85, band: 'strong' },
  { min: 75, band: 'good' },
  { min: 60, band: 'fair' },
  { min: 0, band: 'needs-work' },
];

export const BULLET_MIN_WORDS = 6;
export const BULLET_MAX_WORDS = 35;
/** Share of bullets that should carry a number for full metric points. */
export const METRIC_TARGET_RATIO = 0.5;
export const MAX_FONTS = 2;
export const MAX_PAGES = 2;
/** Years of experience below which a resume should fit on one page. */
export const MIN_YEARS_FOR_TWO_PAGES = 3;
/** A JD term under a Requirements / Must have section counts this many times. */
export const REQUIRED_WEIGHT = 2;
/** Same opening verb allowed this many times before it counts as repetition. */
export const REPEAT_VERB_MAX = 2;
/** Job title word overlap needed to pass the title check. */
export const TITLE_MATCH_TARGET = 0.5;
/** Skill match (weighted %) needed to pass the JD skills check. */
export const SKILLS_MATCH_TARGET = 0.75;
/** Per-bullet fix checks emitted per content rule. */
export const MAX_BULLET_FIXES = 3;
