import { describe, it, expect } from 'vitest';
import { escapeLatex, jsonToLatex } from './latexGenerator';

describe('escapeLatex', () => {
  it('escapes ampersand', () => {
    expect(escapeLatex('&')).toBe('\\&');
  });

  it('escapes percent', () => {
    expect(escapeLatex('%')).toBe('\\%');
  });

  it('escapes dollar', () => {
    expect(escapeLatex('$')).toBe('\\$');
  });

  it('escapes hash', () => {
    expect(escapeLatex('#')).toBe('\\#');
  });

  it('escapes underscore', () => {
    expect(escapeLatex('_')).toBe('\\_');
  });

  it('escapes braces', () => {
    expect(escapeLatex('{')).toBe('\\{');
    expect(escapeLatex('}')).toBe('\\}');
  });

  it('escapes tilde', () => {
    expect(escapeLatex('~')).toBe('\\textasciitilde ');
  });

  it('escapes caret', () => {
    expect(escapeLatex('^')).toBe('\\textasciicircum ');
  });

  it('escapes backslash without double-escaping', () => {
    expect(escapeLatex('\\')).toBe('\\textbackslash ');
  });

  it('escapes a mixed string', () => {
    expect(escapeLatex('R&D 100% $5 #1 a_b {x} \\')).toBe(
      'R\\&D 100\\% \\$5 \\#1 a\\_b \\{x\\} \\textbackslash ',
    );
  });

  it('returns empty string for empty or missing input', () => {
    expect(escapeLatex('')).toBe('');
    expect(escapeLatex(undefined)).toBe('');
    expect(escapeLatex(null)).toBe('');
  });
});

describe('jsonToLatex', () => {
  it('escapes the candidate name in the output', () => {
    const json = JSON.stringify({ personalInfo: { name: 'R&D' } });
    const out = jsonToLatex(json, '1', 'sans');
    expect(out).toContain('R\\&D');
  });
});

it('accepts the pre-v2 string description', () => {
  const tex = jsonToLatex(JSON.stringify({ experience: [{ role: 'Dev', company: 'X', startDate: '2020', endDate: '2021', description: '- Cut costs 20%\n- Led team' }] }), '1', 'sans');
  expect(tex).toContain('\\resumeItem{Cut costs 20\\%}');
  expect(tex).toContain('\\resumeItem{Led team}');
});
