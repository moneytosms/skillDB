import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { classifyInput, type Classified } from '../../lib/classify';
import { newBullet } from '../../lib/profile';
import { useStore } from '../../store/useStore';
import { useHasModel } from '../NeedsModel';

export type OmniboxAction = { id: string; label: string; hint?: string; disabled?: boolean; run: () => void | Promise<void> };

/** Public GitHub API, no key: repo -> project draft. */
export async function fetchRepoProject(owner: string, repo: string, fetcher: typeof fetch = fetch) {
  const res = await fetcher(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  if (res.status === 404) throw new Error('That GitHub repository was not found or is private.');
  if (!res.ok) throw new Error(`GitHub answered ${res.status}. Try again later.`);
  const r = await res.json();
  return {
    name: String(r.name ?? repo),
    description: String(r.description ?? ''),
    link: String(r.html_url ?? `https://github.com/${owner}/${repo}`),
    technologies: [r.language, ...(Array.isArray(r.topics) ? r.topics : [])].filter((t): t is string => typeof t === 'string' && !!t),
  };
}

/** What the omnibox can do with a pasted or dropped text. Empty when nothing was recognised. */
export function useOmniboxActions(text: string, onDone?: () => void): { detected: Classified; actions: OmniboxAction[] } {
  const navigate = useNavigate();
  const experience = useStore((s) => s.profile.experience);
  const hasExtract = useHasModel('extract');
  const detected = useMemo(() => classifyInput(text), [text]);

  const done = (fn: () => void | Promise<void>) => async () => {
    await fn();
    onDone?.();
  };

  const actions: OmniboxAction[] = [];
  switch (detected.kind) {
    case 'job-description':
      actions.push({ id: 'tailor', label: 'Tailor a resume for this job', hint: 'Opens Build with the job description filled in', run: done(() => navigate('/builder', { state: { jobDescription: detected.text } })) });
      break;
    case 'resume-file':
      actions.push({ id: 'import-file', label: 'Review and import this file', hint: 'Shows what changes before anything is saved', run: done(() => navigate('/welcome', { state: { importText: text.trim() } })) });
      break;
    case 'resume':
      actions.push({
        id: 'import-text', label: 'Import this resume into your vault', disabled: !hasExtract,
        hint: hasExtract ? 'AI reads it, then you review the changes' : 'Needs an AI model (Settings > Providers & Keys)',
        run: done(() => navigate('/profile?section=import', { state: { resumeText: detected.text } })),
      });
      break;
    case 'github-repo':
      actions.push({
        id: 'repo', label: `Add ${detected.owner}/${detected.repo} as a project`, hint: 'Reads the public GitHub page: name, description, language, topics',
        run: done(async () => {
          try {
            useStore.getState().addProject(await fetchRepoProject(detected.owner, detected.repo));
            toast.success('Project added. Review it in your vault.');
            navigate('/profile?section=projects');
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not read the repository.');
          }
        }),
      });
      break;
    case 'job-url':
      actions.push({ id: 'job-url', label: 'Open the job posting', hint: 'Copy the job description from the page and paste it here to tailor', run: done(() => void window.open(detected.url, '_blank', 'noopener')) });
      break;
    case 'bullet':
      if (experience.length === 0) {
        actions.push({ id: 'add-exp', label: 'Add an experience first', hint: 'Bullets belong to a role', run: done(() => navigate('/profile?section=experience')) });
      }
      for (const e of experience) {
        actions.push({
          id: `bullet-${e.id}`, label: `Add bullet to ${[e.role, e.company].filter(Boolean).join(' at ') || 'untitled role'}`,
          run: done(() => {
            useStore.getState().updateExperience(e.id, { bullets: [...e.bullets, newBullet(detected.text)] });
            toast.success('Bullet added.');
          }),
        });
      }
      break;
  }
  return { detected, actions };
}
