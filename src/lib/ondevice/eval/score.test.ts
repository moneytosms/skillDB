import { describe, expect, it } from 'vitest';
import { evalCases, toExtracted } from './fixtures';
import { proposeThresholds, scoreExtraction, summarize, type CaseResult, type Summary } from './score';

const [first] = evalCases();
const base = (over: Partial<CaseResult> = {}): CaseResult => ({
  id: 'c',
  validJson: true,
  schemaValid: true,
  accuracy: 1,
  ms: 1000,
  outputTokens: 10,
  tokensPerSecond: 10,
  attempts: 1,
  raw: '{}',
  ...over,
});
const summary = (over: Partial<Summary> = {}): Summary => ({
  validJsonRate: 1,
  schemaValidRate: 1,
  meanAccuracy: 1,
  tokensPerSecond: 10,
  loadMs: 0,
  loaded: true,
  casesWithOutput: 1,
  perCase: [],
  ...over,
});

describe('scoreExtraction', () => {
  it('scores a perfect extraction as 1', () => {
    const { accuracy, fields } = scoreExtraction(first.expected, toExtracted(first.expected));
    expect(accuracy).toBe(1);
    expect(Object.values(fields).every(Boolean)).toBe(true);
  });

  it('ignores punctuation and case in text fields', () => {
    const got = toExtracted(first.expected);
    got.personalInfo.name = first.expected.personalInfo.name.toUpperCase();
    expect(scoreExtraction(first.expected, got).accuracy).toBe(1);
  });

  it('lowers the score when the email is wrong', () => {
    const got = toExtracted(first.expected);
    got.personalInfo.email = 'someone.else@example.com';
    const { accuracy, fields } = scoreExtraction(first.expected, got);
    expect(fields['personalInfo.email']).toBe(false);
    expect(accuracy).toBeLessThan(1);
    expect(accuracy).toBeGreaterThan(0);
  });

  it('lowers the score when a job is missing', () => {
    const got = toExtracted(first.expected);
    got.experience = got.experience.slice(1);
    const { accuracy, fields } = scoreExtraction(first.expected, got);
    expect(fields['experience.0.company']).toBe(false);
    expect(accuracy).toBeLessThan(1);
  });

  it('treats phone numbers as equal when only the formatting differs', () => {
    const got = toExtracted(first.expected);
    got.personalInfo.phone = first.expected.personalInfo.phone.replace(/\D/g, '');
    expect(scoreExtraction(first.expected, got).fields['personalInfo.phone']).toBe(true);
  });

  it('scores skill items as present or absent', () => {
    const got = toExtracted(first.expected);
    got.skills[0].items = [];
    const { fields } = scoreExtraction(first.expected, got);
    expect(fields['skills.0.items']).toBe(false);
  });

  it('scores an empty extraction as 0', () => {
    const got = toExtracted(first.expected);
    got.personalInfo = { ...got.personalInfo, name: '', email: '', phone: '', location: '', linkedin: '', github: '' };
    got.experience = [];
    got.education = [];
    got.projects = [];
    got.skills = [];
    expect(scoreExtraction(first.expected, got).accuracy).toBe(0);
  });
});

describe('summarize', () => {
  it('computes rates, mean accuracy and median speed', () => {
    const s = summarize(
      [
        base({ accuracy: 1, tokensPerSecond: 4 }),
        base({ validJson: false, schemaValid: false, accuracy: 0, tokensPerSecond: 20 }),
        base({ accuracy: 0.5, tokensPerSecond: 8 }),
      ],
      { ms: 1234, loaded: true },
    );
    expect(s.validJsonRate).toBeCloseTo(2 / 3);
    expect(s.schemaValidRate).toBeCloseTo(2 / 3);
    expect(s.meanAccuracy).toBeCloseTo(0.5);
    expect(s.tokensPerSecond).toBe(8);
    expect(s.loadMs).toBe(1234);
    expect(s.loaded).toBe(true);
    expect(s.casesWithOutput).toBe(3);
  });

  it('returns zeros for no results', () => {
    const s = summarize([]);
    expect(s.meanAccuracy).toBe(0);
    expect(s.tokensPerSecond).toBe(0);
    expect(s.loaded).toBe(false);
  });
});

describe('proposeThresholds', () => {
  it('enables extract at exactly 0.9 schema validity and 0.8 accuracy', () => {
    expect(proposeThresholds(summary({ schemaValidRate: 0.9, meanAccuracy: 0.8 })).extract).toBe(true);
  });

  it('disables extract just below either boundary', () => {
    expect(proposeThresholds(summary({ schemaValidRate: 0.89, meanAccuracy: 0.9 })).extract).toBe(false);
    expect(proposeThresholds(summary({ schemaValidRate: 1, meanAccuracy: 0.79 })).extract).toBe(false);
  });

  it('enables chat and rewrite at exactly 5 tokens per second', () => {
    const t = proposeThresholds(summary({ tokensPerSecond: 5 }));
    expect(t.chat).toBe(true);
    expect(t.rewrite).toBe(true);
  });

  it('disables chat and rewrite just below 5 tokens per second', () => {
    const t = proposeThresholds(summary({ tokensPerSecond: 4.99 }));
    expect(t.chat).toBe(false);
    expect(t.rewrite).toBe(false);
  });

  it('disables generation tasks when the model did not load or produced nothing', () => {
    expect(proposeThresholds(summary({ loaded: false })).chat).toBe(false);
    expect(proposeThresholds(summary({ casesWithOutput: 0 })).rewrite).toBe(false);
  });
});
