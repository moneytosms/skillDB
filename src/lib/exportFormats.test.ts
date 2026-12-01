// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { strFromU8, unzipSync } from 'fflate';
import v1 from '../test/fixtures/v1-export.json';
import { normalizeProfile, profileToResume } from './profile';
import { DEFAULT_OPTIONS } from './render/options';
import { buildZip, cvPdf, jsonResumeFile, profileToMarkdown } from './exportFormats';
import { DEFAULT_PREFERENCES, type GeneratedResume } from '../store/useStore';

const { validate } = createRequire(import.meta.url)('@jsonresume/schema') as { validate: (j: unknown, cb: (err: unknown) => void) => void };
const old = (v1 as any).state;
const profile = normalizeProfile(old.profile);
const resumes: GeneratedResume[] = [...old.resumes, { id: 'bad', jobDescription: 'x', content: 'not json', createdAt: '2026-05-20T12:00:00.000Z' }];

describe('export formats', () => {
  it('writes the vault as Markdown', () => {
    const md = profileToMarkdown(profile);
    expect(md.startsWith('# Priya Raman\n')).toBe(true);
    for (const h of ['## Experience', '## Projects', '## Education', '## Skills', '## Other']) expect(md).toContain(h);
    expect(md).toContain('- Mentored 4 engineers');
    expect(profileToMarkdown(normalizeProfile({}))).toBe('# Resume\n');
  });

  it('writes a JSON Resume file that validates', async () => {
    const err = await new Promise((r) => validate(JSON.parse(jsonResumeFile(profile)), r));
    expect(err).toBeNull();
  });

  it('renders the master CV from the whole vault', async () => {
    const render = vi.fn(async () => new Uint8Array([1]));
    await cvPdf(profile, { ...DEFAULT_OPTIONS, template: 'modern' }, render);
    expect(render).toHaveBeenCalledWith(expect.stringContaining('#import "/lib.typ"'), profileToResume(profile), expect.objectContaining({ template: 'modern' }));
  });

  it('zips every format plus History PDFs and .tex files', async () => {
    const zip = await buildZip({
      state: { profile, resumes, preferences: DEFAULT_PREFERENCES, apiKeys: old.apiKeys },
      cvPdf: new Uint8Array([37, 80, 68, 70]),
      getPdf: async (id) => (id === 'res-2' ? new Uint8Array([9]) : undefined),
      now: new Date('2026-12-01T10:00:00Z'),
    });
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual([
      'cv.md', 'cv.pdf', 'history/2026-04-02-1.tex', 'history/2026-05-20-1.pdf', 'history/2026-05-20-1.tex',
      'resume.json', 'skilldb-backup-2026-12-01.json',
    ]); // the invalid resume (2026-05-20-2) gets no files
    const backup = JSON.parse(strFromU8(files['skilldb-backup-2026-12-01.json']));
    expect(backup).toMatchObject({ format: 'skilldb', version: 2 });
    expect(backup.data.apiKeys).toBeUndefined();
  });
});
