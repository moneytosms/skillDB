import type { ParsedResume } from '../parse/types';

export type AtsGroupId = 'parse' | 'jd' | 'content' | 'format';

/**
 * Where a Fix action goes. `field` targets are Profile deep links, opened as
 * `/profile?focus=<target>`. Target grammar:
 *   personalInfo/<field>             e.g. personalInfo/email
 *   experience/<expId>               experience/<expId>/bullets/<bulletId>
 *   education/<eduId> | projects/<projId> | skills | miscellaneous/<id>
 * `rewrite` = AI bullet rewrite (only offered when a model is available).
 */
export type AtsFix =
  | { kind: 'field'; target: string; label: string }
  | { kind: 'rewrite'; target: string; label: string };

export type AtsCheck = {
  id: string; // stable, e.g. 'contact-email', 'bullet-metric:<bulletId>'
  group: AtsGroupId;
  passed: boolean;
  points: number; // earned
  max: number; // possible
  message: string; // plain, specific explanation
  fix?: AtsFix;
};

export type AtsGroup = { id: AtsGroupId; label: string; score: number; max: number };

export type AtsBand = 'strong' | 'good' | 'fair' | 'needs-work';

export type AtsResult = {
  score: number; // 0..100, rescaled when no JD
  band: AtsBand;
  groups: AtsGroup[]; // 'jd' omitted when no JD
  checks: AtsCheck[];
  jdMatch?: { matched: string[]; missing: string[]; percent: number };
};

export type AtsInput = { parsed: ParsedResume; jd?: string };

/** Implemented in ./score.ts. Pure, deterministic. */
export type ScoreResume = (input: AtsInput) => AtsResult;
