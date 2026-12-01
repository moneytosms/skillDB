import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Circle } from 'lucide-react';
import { useStore, type ProfileData } from '../store/useStore';
import { MagicImport } from '../components/profile/MagicImport';
import { PersonalInfoEditor } from '../components/profile/editors/PersonalInfoEditor';
import { ExperienceEditor } from '../components/profile/editors/ExperienceEditor';
import { ProjectEditor } from '../components/profile/editors/ProjectEditor';
import { EducationEditor } from '../components/profile/editors/EducationEditor';
import { SkillsEditor } from '../components/profile/editors/SkillsEditor';
import { MiscEditor } from '../components/profile/editors/MiscEditor';

type SectionId = 'personal' | 'experience' | 'projects' | 'education' | 'skills' | 'other' | 'import';

type Section = {
  id: SectionId;
  label: string;
  purpose: string;
  context: string;
  /** number of entries, or null for sections that are not lists */
  count: (p: ProfileData) => number | null;
  complete: (p: ProfileData) => boolean;
  Editor: () => ReactNode;
};

const SECTIONS: Section[] = [
  {
    id: 'personal',
    label: 'Personal info',
    purpose: 'Name, contact and links',
    context: 'Recruiters read this first. Add a name, an email and the links you want them to open.',
    count: () => null,
    complete: (p) => !!(p.personalInfo.name.trim() && p.personalInfo.email.trim()),
    Editor: PersonalInfoEditor,
  },
  {
    id: 'experience',
    label: 'Experience',
    purpose: 'Jobs and internships, with bullets',
    context: 'List roles newest first. Each bullet is one result: start with a verb, end with a number. The coach flags weak bullets as you type.',
    count: (p) => p.experience.length,
    complete: (p) => p.experience.length > 0,
    Editor: ExperienceEditor,
  },
  {
    id: 'projects',
    label: 'Projects',
    purpose: 'Things you built on your own',
    context: 'Pick projects that show skills your jobs do not. Tag the technologies so resumes can match them to a job.',
    count: (p) => p.projects.length,
    complete: (p) => p.projects.length > 0,
    Editor: ProjectEditor,
  },
  {
    id: 'education',
    label: 'Education',
    purpose: 'Degrees and schools',
    context: 'Add degrees newest first. Grades are optional; include them when they help.',
    count: (p) => p.education.length,
    complete: (p) => p.education.length > 0,
    Editor: EducationEditor,
  },
  {
    id: 'skills',
    label: 'Skills',
    purpose: 'Grouped by category',
    context: 'Group skills by category. Suggestions come from what you already tagged in projects and bullets.',
    count: (p) => p.skills.length,
    complete: (p) => p.skills.some((s) => s.items.length > 0),
    Editor: SkillsEditor,
  },
  {
    id: 'other',
    label: 'Other',
    purpose: 'Awards, certifications, volunteering',
    context: 'Anything that does not fit above: awards, certifications, volunteering and publications.',
    count: (p) => p.miscellaneous.length,
    complete: (p) => p.miscellaneous.length > 0,
    Editor: MiscEditor,
  },
  {
    id: 'import',
    label: 'Import',
    purpose: 'Fill the vault from an old resume',
    context: 'Upload a PDF, DOCX or image. It is read on this device; an AI model is optional.',
    count: () => null,
    complete: () => false,
    Editor: MagicImport,
  },
];

const FILLABLE = SECTIONS.filter((s) => s.id !== 'import');

/** Shows "Saved" briefly after each profile change; edits are written through to the vault automatically. */
function SaveStatus() {
  const profile = useStore((s) => s.profile);
  const [saved, setSaved] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaved(true);
    const t = setTimeout(() => setSaved(false), 1500);
    return () => clearTimeout(t);
  }, [profile]);

  return (
    <span role="status" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      {saved ? (
        <>
          <Check className="w-3.5 h-3.5" /> Saved
        </>
      ) : (
        'Changes save as you type'
      )}
    </span>
  );
}

export default function Profile() {
  const profile = useStore((s) => s.profile);
  const [params, setParams] = useSearchParams();
  const requested = params.get('section');
  const index = Math.max(0, SECTIONS.findIndex((s) => s.id === requested));
  const section = SECTIONS[index];
  const next = SECTIONS[index + 1];
  const done = FILLABLE.filter((s) => s.complete(profile)).length;
  const Editor = section.Editor;
  const focus = params.get('focus');

  // ATS Fix links: scroll to the field, focus it and flash a ring for 2 s.
  useEffect(() => {
    if (!focus) return;
    let clear: ReturnType<typeof setTimeout> | undefined;
    let target: HTMLElement | null = null;
    const locate = () => document.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
    const show = (el: HTMLElement) => {
      target = el;
      el.scrollIntoView?.({ block: 'center' });
      const input = el.matches('input, textarea, select') ? el : el.querySelector<HTMLElement>('input, textarea, select');
      (input ?? el).focus({ preventScroll: true });
      el.classList.add('ring-2', 'ring-ring');
      clear = setTimeout(() => el.classList.remove('ring-2', 'ring-ring'), 2000);
    };
    const found = locate();
    let frame: number | undefined;
    if (found) show(found);
    else
      frame = requestAnimationFrame(() => {
        const late = locate();
        if (late) show(late);
      });
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (clear) clearTimeout(clear);
      target?.classList.remove('ring-2', 'ring-ring');
    };
  }, [focus, section.id]);

  const go = (id: SectionId) => {
    setParams({ section: id });
    window.scrollTo?.({ top: 0 });
  };

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto flex flex-col md:flex-row gap-6 md:gap-8">
      <nav aria-label="Profile sections" className="w-full md:w-64 shrink-0 flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {done} of {FILLABLE.length} sections filled
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-secondary overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${(done / FILLABLE.length) * 100}%` }} />
          </div>
        </div>
        <ol className="flex flex-row md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
          {SECTIONS.map((s) => {
            const active = s.id === section.id;
            const count = s.count(profile);
            const complete = s.complete(profile);
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  aria-current={active ? 'step' : undefined}
                  className={`w-full text-left px-3 py-2 rounded-lg flex items-start gap-2 transition-colors ${
                    active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {s.id === 'import' ? (
                    <span className="w-4 shrink-0" />
                  ) : complete ? (
                    <Check className="w-4 h-4 mt-0.5 shrink-0" aria-label="Filled" />
                  ) : (
                    <Circle className="w-4 h-4 mt-0.5 shrink-0" aria-label="Empty" />
                  )}
                  <span className="flex flex-col min-w-0">
                    <span className="text-sm font-medium whitespace-nowrap">
                      {s.label}
                      {count !== null && <span className="ml-1.5 text-xs text-muted-foreground">{count}</span>}
                    </span>
                    <span className="hidden md:block text-xs text-muted-foreground">{s.purpose}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="flex-1 min-w-0 flex flex-col gap-4" aria-labelledby="profile-section-title">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">
              Step {index + 1} of {SECTIONS.length}
            </p>
            <h2 id="profile-section-title" className="text-xl font-semibold">
              {section.label}
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-prose">{section.context}</p>
          </div>
          <SaveStatus />
        </header>

        {section.id === 'import' ? (
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <Editor />
          </div>
        ) : (
          <Editor key={section.id} />
        )}

        {next && (
          <button
            type="button"
            onClick={() => go(next.id)}
            className="self-end inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent"
          >
            Next: {next.label} <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </section>
    </div>
  );
}
