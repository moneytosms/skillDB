export type LintRule = 'weak-verb' | 'no-metric' | 'passive' | 'length' | 'first-person' | 'buzzword';
export type LintIssue = { rule: LintRule; message: string };

const WEAK_VERBS = ['helped', 'worked', 'responsible', 'assisted', 'participated', 'handled', 'did', 'made', 'tried', 'involved'];
const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|hundreds|thousand|thousands|million|millions|billion|billions|dozen|dozens|double|doubled|triple|tripled|half|halved)\b/i;
const BUZZWORDS = [
  'synergy', 'rockstar', 'ninja', 'guru', 'go-getter', 'team player', 'hard-working', 'detail-oriented',
  'results-driven', 'think outside the box', 'leverage', 'leveraged', 'dynamic', 'passionate',
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BUZZ_RE = new RegExp(`(?<![\\w-])(${BUZZWORDS.map(escape).join('|')})(?![\\w-])`, 'gi');

/** Deterministic checks for one resume bullet. Empty text has no issues. */
export function lintBullet(text: string): LintIssue[] {
  const t = text.trim();
  if (!t) return [];
  const issues: LintIssue[] = [];
  const words = t.split(/\s+/);
  const first = words[0].toLowerCase().replace(/[^a-z]/g, '');

  if (WEAK_VERBS.includes(first)) issues.push({ rule: 'weak-verb', message: 'Starts with a weak verb: try Led, Built, Cut' });
  if (!/[\d%$]/.test(t) && !NUMBER_WORDS.test(t)) issues.push({ rule: 'no-metric', message: 'No number: add a metric or scale' });
  if (/\b(was|were|been|being|is|are)\s+\w+ed\b/i.test(t)) issues.push({ rule: 'passive', message: 'Passive voice: say who did it' });
  if (words.length < 6) issues.push({ rule: 'length', message: 'Too short: say what changed and how' });
  else if (words.length > 35) issues.push({ rule: 'length', message: 'Too long: keep it under 35 words' });
  if (/\b(I|me|my|we|our)\b/i.test(t)) issues.push({ rule: 'first-person', message: 'First person: drop I, my, we' });
  const buzz = [...new Set([...t.matchAll(BUZZ_RE)].map((m) => m[1].toLowerCase()))];
  if (buzz.length) issues.push({ rule: 'buzzword', message: `Buzzword: ${buzz.join(', ')}` });
  return issues;
}
