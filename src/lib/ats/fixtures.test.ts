// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { FIXTURE_PROFILES } from '../parse/fixtures/profiles';
import { parsePdf, setPdfjs } from '../parse';
import { TEMPLATES } from '../render/templates';
import { DEFAULT_OPTIONS } from '../render/options';
import { compileTest } from '../render/testCompiler';
import { profileToResume } from '../profile';
import { scoreResume } from './score';

const JD = 'Senior frontend engineer. React, TypeScript, testing, accessibility, design systems.';

beforeAll(() => setPdfjs(pdfjs));

describe('ATS score on fixture resumes', () => {
  for (const { template, profile } of FIXTURE_PROFILES) {
    it(`scores ${template} stably`, async () => {
      const tpl = TEMPLATES.find((t) => t.id === template)!;
      const pdf = await compileTest(tpl.source, profileToResume(profile), { ...DEFAULT_OPTIONS, template: tpl.id }, 'pdf');
      const parsed = await parsePdf(pdf);

      const first = scoreResume({ parsed });
      expect(scoreResume({ parsed })).toEqual(first);
      expect(first.score).toBeGreaterThanOrEqual(0);
      expect(first.score).toBeLessThanOrEqual(100);
      expect({
        score: first.score,
        band: first.band,
        groups: first.groups,
      }).toMatchSnapshot('no job description');

      const withJd = scoreResume({ parsed, jd: JD });
      expect(scoreResume({ parsed, jd: JD })).toEqual(withJd);
      expect(withJd.score).toBeGreaterThanOrEqual(0);
      expect(withJd.score).toBeLessThanOrEqual(100);
      expect({
        score: withJd.score,
        band: withJd.band,
        groups: withJd.groups,
      }).toMatchSnapshot('with job description');
    });
  }
});
