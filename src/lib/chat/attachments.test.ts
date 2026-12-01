// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { setPdfjs } from '../parse';
import { FIXTURE_PROFILES } from '../parse/fixtures/profiles';
import { TEMPLATES } from '../render/templates';
import { DEFAULT_OPTIONS } from '../render/options';
import { compileTest } from '../render/testCompiler';
import { profileToResume } from '../profile';
import { ATTACHMENT_PREFIX, attachmentPart, attachmentText, parseAttachment } from './attachments';

beforeAll(() => setPdfjs(pdfjs));

describe('attachments', () => {
  it('reads .txt and .md as text', async () => {
    expect(await attachmentText(new File(['Senior engineer at Acme'], 'notes.txt', { type: 'text/plain' }))).toBe('Senior engineer at Acme');
    expect(await attachmentText(new File(['# Job\nRust'], 'job.md'))).toBe('# Job\nRust');
  });

  it('throws a plain error when nothing is readable', async () => {
    await expect(attachmentText(new File(['   '], 'empty.txt'))).rejects.toThrow('No readable text found in empty.txt.');
  });

  it('reads a PDF text layer', async () => {
    const { template, profile } = FIXTURE_PROFILES[0];
    const tpl = TEMPLATES.find((t) => t.id === template)!;
    const pdf = await compileTest(tpl.source, profileToResume(profile), { ...DEFAULT_OPTIONS, template: tpl.id }, 'pdf');
    const text = await attachmentText(new File([pdf], 'resume.pdf', { type: 'application/pdf' }));
    expect(text).toContain(profile.personalInfo.name);
    expect(text).toContain(profile.experience[0].company);
  });

  it('builds and parses attachment parts', () => {
    const part = attachmentPart('job.txt', 'Rust role');
    expect(part).toEqual({ type: 'text', text: `${ATTACHMENT_PREFIX}job.txt]\nRust role` });
    expect(parseAttachment(part.text)).toEqual({ name: 'job.txt', text: 'Rust role' });
    expect(parseAttachment('hello')).toBeNull();
  });
});
