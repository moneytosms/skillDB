// @vitest-environment node
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/resume.json';
import { DEFAULT_OPTIONS } from './options';
import { findTemplate } from './templates';
import { svgTest } from './testCompiler';
import { countPages } from './pages';
import { fitToOnePage, longestItems } from './fit';

const standard = findTemplate('standard').source;
const withJobs = (n: number) => ({ ...fixture, experience: Array.from({ length: n }, (_, i) => ({ ...fixture.experience[i % 2] })) });
const pagesOf = (data: unknown) => async (o: typeof DEFAULT_OPTIONS) => countPages(await svgTest(standard, data, o));

describe('fit to one page', () => {
  it('leaves a one-page resume alone', async () => {
    const r = await fitToOnePage(DEFAULT_OPTIONS, pagesOf(fixture));
    expect(r).toEqual({ options: DEFAULT_OPTIONS, fits: true });
  }, 60_000);

  it('tightens a slightly overflowing resume onto one page', async () => {
    const data = withJobs(8);
    expect(await pagesOf(data)(DEFAULT_OPTIONS)).toBe(2);
    const r = await fitToOnePage(DEFAULT_OPTIONS, pagesOf(data));
    expect(r.fits).toBe(true);
    expect(await pagesOf(data)(r.options)).toBe(1);
    expect(r.options.fontSize).toBeGreaterThanOrEqual(9);
  }, 60_000);

  it('reports a heavily overflowing resume and keeps the original options', async () => {
    const r = await fitToOnePage(DEFAULT_OPTIONS, pagesOf(withJobs(20)));
    expect(r).toEqual({ options: DEFAULT_OPTIONS, fits: false });
  }, 60_000);

  it('lists the longest items first', () => {
    const items = longestItems(fixture, 2);
    expect(items).toHaveLength(2);
    expect(items[0].length).toBeGreaterThanOrEqual(items[1].length);
    expect(longestItems({})).toEqual([]);
  });
});
