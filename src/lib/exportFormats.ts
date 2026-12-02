import { strToU8, zipSync } from 'fflate';
import type { GeneratedResume, ProfileData } from '../store/useStore';
import { buildExport, DEFAULT_GROUPS, type ExportState } from './exportData';
import { toJsonResume } from './jsonResume';
import { jsonToLatex } from './latexGenerator';
import { profileToResume } from './profile';
import { renderPdf } from './render';
import type { RenderOptions } from './render/options';
import { findTemplate } from './render/templates';

const day = (iso: string | Date) => new Date(iso).toISOString().slice(0, 10);
const span = (start: string, end: string, current: boolean) => [start, current ? 'Present' : end].filter(Boolean).join(' - ');

/** Whole vault as plain Markdown, easy to paste into any LLM. Empty sections are left out. */
export function profileToMarkdown(p: ProfileData): string {
  const i = p.personalInfo;
  const out: string[] = [`# ${i.name || 'Resume'}`];
  const contact = [i.location, i.email, i.phone, i.website, i.linkedin, i.github].filter(Boolean).join(' | ');
  if (contact) out.push(contact);
  if (i.summary) out.push('', i.summary);
  const section = (title: string, lines: string[]) => lines.length && out.push('', `## ${title}`, ...lines);

  section('Experience', p.experience.flatMap((e) => [
    '', `### ${[e.role, e.company].filter(Boolean).join(', ')}${span(e.startDate, e.endDate, e.current) ? ` (${span(e.startDate, e.endDate, e.current)})` : ''}`,
    ...e.bullets.map((b) => `- ${b.text}${b.metric ? ` (${b.metric})` : ''}`),
  ]));
  section('Projects', p.projects.flatMap((x) => [
    '', `### ${x.name}`, ...[x.link, x.technologies.length ? `Technologies: ${x.technologies.join(', ')}` : '', x.description].filter(Boolean),
  ]));
  section('Education', p.education.map((e) =>
    `- ${[e.degree, e.institution].filter(Boolean).join(', ')}${span(e.startDate, e.endDate, e.current) ? ` (${span(e.startDate, e.endDate, e.current)})` : ''}${e.cgpa ? `, CGPA ${e.cgpa}` : ''}`,
  ));
  section('Skills', p.skills.filter((s) => s.items.length).map((s) => `- ${s.category}: ${s.items.join(', ')}`));
  const types = [...new Set(p.miscellaneous.map((m) => m.type || 'Other'))];
  section('Other', types.flatMap((t) => [
    '', `### ${t}`,
    ...p.miscellaneous.filter((m) => (m.type || 'Other') === t).map((m) => `- ${[m.title, m.subtitle, m.date].filter(Boolean).join(', ')}${m.description ? `: ${m.description}` : ''}`),
  ]));
  return out.join('\n') + '\n';
}

export const jsonResumeFile = (p: ProfileData) => JSON.stringify(toJsonResume(p), null, 2);

/** Master CV: the whole vault through a Typst template. */
export const cvPdf = (p: ProfileData, options: RenderOptions, render = renderPdf) =>
  render(findTemplate(options.template).source, profileToResume(p), options);

export async function buildZip(input: {
  state: ExportState;
  cvPdf: Uint8Array;
  getPdf: (id: string) => Promise<Uint8Array | undefined>;
  now?: Date;
}): Promise<Uint8Array> {
  const { state, now = new Date() } = input;
  const files: Record<string, Uint8Array> = {
    [`skilldb-backup-${day(now)}.json`]: strToU8(JSON.stringify(buildExport(state, DEFAULT_GROUPS, now), null, 2)),
    'cv.md': strToU8(profileToMarkdown(state.profile)),
    'cv.pdf': input.cvPdf,
    'resume.json': strToU8(jsonResumeFile(state.profile)),
  };
  const perDay = new Map<string, number>();
  for (const r of [...state.resumes].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) as GeneratedResume[]) {
    const d = day(r.createdAt);
    const n = (perDay.get(d) ?? 0) + 1;
    perDay.set(d, n);
    const base = `history/${d}-${n}`;
    const pdf = await input.getPdf(r.id);
    if (pdf) files[`${base}.pdf`] = pdf;
    try {
      JSON.parse(r.content);
      files[`${base}.tex`] = strToU8(jsonToLatex(r.content, '1', 'sans'));
    } catch {
      // content that is not valid resume JSON has no .tex
    }
  }
  return zipSync(files);
}

/** Saves bytes or text as a file through a temporary link. */
export function download(data: Uint8Array | string, name: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
