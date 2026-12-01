// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import twoColumn from './fixtures/two-column.typ?raw';
import { FIXTURE_PROFILES } from './fixtures/profiles';
import { parseDocx, parsePdf, setPdfjs } from './index';
import { TEMPLATES } from '../render/templates';
import { DEFAULT_OPTIONS } from '../render/options';
import { compileTest } from '../render/testCompiler';
import { profileToResume } from '../profile';

beforeAll(() => setPdfjs(pdfjs));

describe('fixture resumes rendered by each template', () => {
  for (const { template, profile } of FIXTURE_PROFILES) {
    it(`parses ${template}`, async () => {
      const tpl = TEMPLATES.find((t) => t.id === template)!;
      const pdf = await compileTest(tpl.source, profileToResume(profile), { ...DEFAULT_OPTIONS, template: tpl.id }, 'pdf');
      const r = await parsePdf(pdf);
      const got = r.profile;
      const want = profile;

      expect(r.source).toBe('pdf');
      expect(got.personalInfo.name).toBe(want.personalInfo.name);
      expect(got.personalInfo.email).toBe(want.personalInfo.email);
      expect(got.personalInfo.phone).toBe(want.personalInfo.phone);

      expect(got.experience).toHaveLength(want.experience.length);
      want.experience.forEach((job, i) => {
        expect(got.experience[i].company).toBe(job.company);
        expect(got.experience[i].role).toBe(job.role);
      });
      expect(got.experience[0].bullets.map((b) => b.text)).toContain(want.experience[0].bullets[0].text);

      expect(got.education[0]?.institution).toBe(want.education[0].institution);
      expect(got.skills.flatMap((s) => s.items).length).toBeGreaterThan(0);
      expect(got.skills.flatMap((s) => s.items)).toContain(want.skills[0].items[0]);

      expect(r.meta.columns).toBe(1);
      expect(r.flags.map((f) => f.id)).not.toContain('multi-column');
      expect(r.confidence.experience).toBeGreaterThan(0.5);
    });
  }

  it('keeps certifications and awards as misc items', async () => {
    const f = FIXTURE_PROFILES.find((p) => p.profile.miscellaneous.length)!;
    const tpl = TEMPLATES.find((t) => t.id === f.template)!;
    const r = await parsePdf(await compileTest(tpl.source, profileToResume(f.profile), { ...DEFAULT_OPTIONS, template: tpl.id }, 'pdf'));
    expect(r.profile.miscellaneous.map((m) => m.title)).toContain(f.profile.miscellaneous[0].title);
  });

  it('reports pages, fonts and read progress', async () => {
    const f = FIXTURE_PROFILES[0];
    const tpl = TEMPLATES.find((t) => t.id === f.template)!;
    const progress: number[] = [];
    const r = await parsePdf(await compileTest(tpl.source, profileToResume(f.profile), { ...DEFAULT_OPTIONS, template: tpl.id }, 'pdf'), {
      onProgress: (p) => progress.push(p.done),
    });
    expect(r.meta.pages).toBe(1);
    expect(r.meta.fonts.some((n) => /bold/i.test(n))).toBe(true);
    expect(r.meta.chars).toBeGreaterThan(100);
    expect(progress).toEqual([1]);
    // Link annotations replace their visible text with the URL.
    expect(r.profile.personalInfo.linkedin).toBe(f.profile.personalInfo.linkedin);
  });
});

describe('two-column layout', () => {
  it('flags multi-column', async () => {
    const r = await parsePdf(await compileTest(twoColumn, {}, DEFAULT_OPTIONS, 'pdf'));
    expect(r.meta.columns).toBe(2);
    expect(r.flags.map((f) => f.id)).toContain('multi-column');
    expect(r.profile.personalInfo.email).toBe('jordan.lee@example.com');
  });
});

const docx = (paragraphs: string[]) => {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`).join('');
  const zip = zipSync({
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    'word/document.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
    ),
  });
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
};

describe('docx', () => {
  it('parses a minimal Word document', async () => {
    const r = await parseDocx(
      docx([
        'Sam Carter',
        'sam.carter@example.com | +1 206 555 0123',
        'EXPERIENCE',
        'Data Engineer, Initech',
        'Feb 2019 - Present',
        '- Built nightly ETL jobs for 300 tables.',
        '- Cut warehouse costs by 20%.',
        'EDUCATION',
        'University of Washington, B.S. Informatics 2014 - 2018',
        'SKILLS',
        'Languages: Python, SQL',
      ]),
    );
    expect(r.source).toBe('docx');
    expect(r.meta.pages).toBe(1);
    expect(r.profile.personalInfo.name).toBe('Sam Carter');
    expect(r.profile.personalInfo.email).toBe('sam.carter@example.com');
    expect(r.profile.experience).toHaveLength(1);
    expect(r.profile.experience[0].role).toBe('Data Engineer');
    expect(r.profile.experience[0].company).toBe('Initech');
    expect(r.profile.experience[0].bullets[0].text).toBe('Built nightly ETL jobs for 300 tables.');
    expect(r.profile.education[0].institution).toBe('University of Washington');
    expect(r.profile.skills[0]).toMatchObject({ category: 'Languages', items: ['Python', 'SQL'] });
  });
});
