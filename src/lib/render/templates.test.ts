// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/resume.json';
import { DEFAULT_OPTIONS } from './options';
import { TEMPLATES } from './templates';
import { compileTest, svgTest } from './testCompiler';

it('has 6 templates with unique ids', () => {
  expect(TEMPLATES).toHaveLength(6);
  expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(6);
});

describe.each(TEMPLATES)('template $id', (t) => {
  const options = { ...DEFAULT_OPTIONS, template: t.id, accent: t.accent ?? DEFAULT_OPTIONS.accent };

  it('compiles the fixture to a PDF', async () => {
    const pdf = await compileTest(t.source, fixture, options, 'pdf');
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
  }, 60_000);

  it('compiles empty data', async () => {
    const pdf = await compileTest(t.source, {}, options, 'pdf');
    expect(pdf.length).toBeGreaterThan(0);
  }, 60_000);

  it('matches the SVG snapshot', async () => {
    const svg = await svgTest(t.source, fixture, options);
    expect(createHash('sha256').update(svg).digest('hex')).toMatchSnapshot();
  }, 60_000);
});
