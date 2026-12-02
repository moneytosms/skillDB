import { describe, expect, it } from 'vitest';
import { lintBullet, type LintRule } from './bulletLint';

const rules = (text: string): LintRule[] => lintBullet(text).map((i) => i.rule);
const CLEAN = 'Cut p99 latency by 40% across 12 services by rewriting the cache layer';

describe('lintBullet', () => {
  it('returns nothing for a strong bullet or empty text', () => {
    expect(lintBullet(CLEAN)).toEqual([]);
    expect(lintBullet('   ')).toEqual([]);
  });

  it('flags weak opening verbs', () => {
    expect(rules('Helped the team ship 3 releases on schedule')).toContain('weak-verb');
    expect(rules('Responsible for 4 services and their on-call rotation')).toContain('weak-verb');
    expect(rules('Shipped 3 releases on schedule with the team')).not.toContain('weak-verb');
    expect(lintBullet('Worked on 3 releases for the platform team')[0].message).toMatch(/weak verb/);
  });

  it('flags bullets without a metric', () => {
    expect(rules('Built the onboarding flow for the mobile app')).toContain('no-metric');
    expect(rules('Built the onboarding flow used by 2k users')).not.toContain('no-metric');
    expect(rules('Grew revenue by a third, saving $ in hosting')).not.toContain('no-metric');
    expect(rules('Doubled signups for the onboarding flow in the app')).not.toContain('no-metric');
    expect(rules('Onboarded three new teams to the shared CI platform')).not.toContain('no-metric');
  });

  it('flags passive voice', () => {
    expect(rules('The API was redesigned to serve 10 regions')).toContain('passive');
    expect(rules('Reports were generated every 5 minutes for ops')).toContain('passive');
    expect(rules('Redesigned the API to serve 10 regions worldwide')).not.toContain('passive');
  });

  it('flags bullets that are too short or too long', () => {
    expect(rules('Built 3 APIs')).toContain('length');
    expect(rules(Array.from({ length: 36 }, (_, i) => `word${i}`).join(' '))).toContain('length');
    expect(rules(CLEAN)).not.toContain('length');
    expect(lintBullet('Built 3 APIs').find((i) => i.rule === 'length')?.message).toMatch(/short/);
  });

  it('flags first person', () => {
    expect(rules('I built 3 APIs for the payments platform team')).toContain('first-person');
    expect(rules('Built 3 APIs for our payments platform team')).toContain('first-person');
    expect(rules('Built 3 APIs for the payments platform in IT')).not.toContain('first-person');
  });

  it('flags buzzwords and names them', () => {
    const issue = lintBullet('Leveraged synergy to ship 3 dynamic features for clients').find((i) => i.rule === 'buzzword');
    expect(issue?.message).toBe('Buzzword: leveraged, synergy, dynamic');
    expect(rules('Was a team player on 4 product launches across regions')).toContain('buzzword');
    expect(rules('Built a dynamically scaled queue for 5 services')).not.toContain('buzzword');
    expect(rules(CLEAN)).not.toContain('buzzword');
  });
});
