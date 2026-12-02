import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Loader2, Square, XCircle } from 'lucide-react';
import { useStore, type GeneratedResume, type ProfileData } from '../store/useStore';
import { AtsView } from '../components/parse/AtsView';
import { AiAtsReview } from '../components/ats/AiAtsReview';
import { useHasModel } from '../components/NeedsModel';
import { aiErrorMessage, rewriteBullet, useAI } from '../lib/ai';
import { getPdf } from '../lib/db';
import { parsePdf, parseResumeFile, type ParsedResume, type ParseProgress } from '../lib/parse';
import { profileToResume } from '../lib/profile';
import { scoreResume } from '../lib/ats/score';
import type { AtsBand, AtsCheck, AtsResult } from '../lib/ats/types';
import { renderPdf } from '../lib/render';
import { DEFAULT_OPTIONS, type RenderOptions } from '../lib/render/options';
import { findTemplate } from '../lib/render/templates';

const ACCEPT = '.pdf,.docx,.png,.jpg,.jpeg,.webp';

type Source = 'upload' | 'history' | 'vault';

const SOURCES: { id: Source; label: string }[] = [
  { id: 'upload', label: 'Upload a file' },
  { id: 'history', label: 'From History' },
  { id: 'vault', label: 'Current Vault' },
];

const BAND_LABEL: Record<AtsBand, string> = {
  strong: 'Strong',
  good: 'Good',
  fair: 'Fair',
  'needs-work': 'Needs work',
};

/** Fix target root -> Profile section id (see the target grammar in src/lib/ats/types.ts). */
const SECTION_FOR: Record<string, string> = {
  personalInfo: 'personal',
  experience: 'experience',
  projects: 'projects',
  education: 'education',
  skills: 'skills',
  miscellaneous: 'other',
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Parsed entries carry fresh parser ids, so map a target onto the matching Vault entry
 * (same company+role / institution / name / title, bullet with the same text).
 * No match -> just the section, without focus.
 */
export function toVaultTarget(target: string, parsed: ProfileData, vault: ProfileData): string | undefined {
  const [root, id, , bulletId] = target.split('/');
  if (!id || root === 'personalInfo') return target;
  const pick = <T extends { id: string }>(from: T[], to: T[], key: (x: T) => string) => {
    const src = from.find((x) => x.id === id);
    return src && to.find((x) => norm(key(x)) === norm(key(src)));
  };
  if (root === 'experience') {
    const exp = pick(parsed.experience, vault.experience, (e) => `${e.company} ${e.role}`);
    if (!exp) return undefined;
    if (!bulletId) return `experience/${exp.id}`;
    const text = parsed.experience.find((e) => e.id === id)?.bullets.find((b) => b.id === bulletId)?.text ?? '';
    const bullet = exp.bullets.find((b) => norm(b.text) === norm(text));
    return bullet ? `experience/${exp.id}/bullets/${bullet.id}` : `experience/${exp.id}`;
  }
  const hit =
    root === 'education' ? pick(parsed.education, vault.education, (e) => e.institution)
    : root === 'projects' ? pick(parsed.projects, vault.projects, (e) => e.name)
    : root === 'miscellaneous' ? pick(parsed.miscellaneous, vault.miscellaneous, (e) => e.title)
    : undefined;
  return hit ? `${root}/${hit.id}` : undefined;
}

function fixHref(target: string, parsed: ProfileData, vault: ProfileData): string | undefined {
  const section = SECTION_FOR[target.split('/')[0]];
  if (!section) return undefined;
  const mapped = toVaultTarget(target, parsed, vault);
  return mapped ? `/profile?section=${section}&focus=${mapped}` : `/profile?section=${section}`;
}

function progressLabel(progress: ParseProgress | null): string {
  if (progress?.stage === 'ocr') {
    const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return `Reading scanned page ${progress.done} of ${progress.total} (${pct}%)`;
  }
  if (progress?.stage === 'extract') return 'Finding fields';
  return 'Reading file';
}

/** Same render path as History.tsx: the exact stored PDF when there is one, otherwise a fresh render. */
async function renderResume(template: string | undefined, options: RenderOptions | undefined, data: unknown): Promise<Uint8Array> {
  const id = template ?? DEFAULT_OPTIONS.template;
  return renderPdf(findTemplate(id).source, data, {
    ...(options ?? DEFAULT_OPTIONS),
    template: id,
  });
}

const chipClass = 'text-xs px-2 py-0.5 rounded-full';

const smallButton =
  'inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-lg text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent disabled:opacity-50';

/** `experience/<expId>/bullets/<bulletId>` -> the bullet and its role, or undefined for other targets. */
function findBullet(profile: ProfileData, target: string) {
  const m = /^experience\/([^/]+)\/bullets\/([^/]+)$/.exec(target);
  const exp = m && profile.experience.find((e) => e.id === m[1]);
  const bullet = exp?.bullets.find((b) => b.id === m![2]);
  return exp && bullet ? { text: bullet.text, role: exp.role, company: exp.company } : undefined;
}

/** Three AI variants of one bullet, shown inline with copy buttons. Nothing is written to the store. */
function RewriteWithAI({ bullet }: { bullet: { text: string; role: string; company: string } }) {
  const { run, stop, running } = useAI();
  const [variants, setVariants] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const start = async () => {
    setError(null);
    try {
      const result = await run((signal) => rewriteBullet(bullet.text, { role: bullet.role, company: bullet.company }, signal));
      if (result) setVariants(result);
    } catch (err) {
      setError(aiErrorMessage(err));
    }
  };

  const copy = async (text: string, i: number) => {
    await navigator.clipboard.writeText(text);
    setCopied(i);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <button type="button" onClick={start} disabled={running} className={smallButton}>
          {running && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Rewrite with AI
        </button>
        {running && (
          <button type="button" onClick={stop} className={smallButton}>
            <Square className="w-4 h-4" aria-hidden="true" /> Stop
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {variants && (
        <ul className="flex flex-col gap-1.5" aria-label="AI rewrites">
          {variants.map((v, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="flex-1 min-w-0 break-words">{v}</span>
              <button
                type="button"
                onClick={() => void copy(v, i)}
                aria-label={copied === i ? 'Copied' : `Copy rewrite ${i + 1}`}
                className="shrink-0 p-1.5 rounded-lg border border-border bg-secondary text-secondary-foreground hover:bg-accent"
              >
                {copied === i ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Ats() {
  const navigate = useNavigate();
  const profile = useStore((s) => s.profile);
  const resumes = useStore((s) => s.resumes);
  const canRewrite = useHasModel('rewrite');
  const [source, setSource] = useState<Source>('upload');
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jdInput, setJdInput] = useState('');
  const [jd, setJd] = useState('');
  const [historyId, setHistoryId] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setJd(jdInput), 300);
    return () => clearTimeout(t);
  }, [jdInput]);

  const result: AtsResult | null = useMemo(() => (parsed ? scoreResume({ parsed, jd: jd.trim() || undefined }) : null), [parsed, jd]);

  const load = async (read: () => Promise<ParsedResume>) => {
    const run = ++runRef.current;
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      const next = await read();
      if (run === runRef.current) setParsed(next);
    } catch (err) {
      if (run === runRef.current) setError(`Could not read this resume. ${err instanceof Error ? err.message : ''}`.trim());
    } finally {
      if (run === runRef.current) setBusy(false);
    }
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void load(() => parseResumeFile(file, { onProgress: setProgress }));
  };

  const pickHistory = (id: string) => {
    setHistoryId(id);
    const resume = resumes.find((r: GeneratedResume) => r.id === id);
    if (!resume) return;
    void load(async () => {
      const stored = await getPdf(resume.id);
      const pdf = stored ?? (await renderResume(resume.template, resume.options, JSON.parse(resume.content)));
      return parsePdf(pdf);
    });
  };

  const scoreVault = () => {
    void load(async () => parsePdf(await renderResume(DEFAULT_OPTIONS.template, DEFAULT_OPTIONS, profileToResume(profile))));
  };

  const fixButton = (check: AtsCheck) => {
    const href = check.fix && parsed && fixHref(check.fix.target, parsed.profile, profile);
    if (!check.fix || !href) return null;
    const bullet = canRewrite && parsed && check.fix.kind === 'field' ? findBullet(parsed.profile, check.fix.target) : undefined;
    const link = (
      <button
        type="button"
        onClick={() => navigate(href)}
        className="self-start px-3 py-1.5 rounded-lg text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent"
      >
        {check.fix.label}
      </button>
    );
    if (!bullet) return link;
    return (
      <div className="flex flex-col gap-2">
        {link}
        <RewriteWithAI bullet={bullet} />
      </div>
    );
  };

  const checks = result?.checks ?? [];
  const aggregates = checks.filter((c) => !c.id.includes(':'));
  const aggregateIds = new Set(aggregates.map((c) => c.id));
  const detailsOf = (id: string) => checks.filter((c) => c.id.startsWith(`${id}:`));
  // Detail checks (id `<rule>:<bulletId>`) nest under their aggregate; orphans stand alone.
  const orphans = checks.filter((c) => c.id.includes(':') && !aggregateIds.has(c.id.split(':')[0]));
  const failed = aggregates.filter((c) => !c.passed);
  const passed = aggregates.filter((c) => c.passed);

  const renderCheck = (c: AtsCheck): ReactNode => (
    <li key={c.id} className="flex flex-col gap-2 py-3 border-t border-border first:border-t-0">
      <div className="flex gap-2 items-start">
        {c.passed ? (
          <Check className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        ) : (
          <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
        )}
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <p className="text-sm break-words">{c.message}</p>
          {fixButton(c)}
        </div>
      </div>
      {detailsOf(c.id).length > 0 && (
        <ul className="ml-6 flex flex-col gap-2">
          {detailsOf(c.id).map((d) => (
            <li key={d.id} className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground break-words">{d.message}</p>
              {fixButton(d)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );

  const progressText = busy ? progressLabel(progress) : null;

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">ATS check</h1>
        <p className="text-muted-foreground mt-1">
          Estimated ATS readiness. No real ATS publishes a score: this is a checklist of what commonly breaks parsing and matching.
        </p>
      </header>

      <section aria-labelledby="ats-source" className="bg-card border border-border rounded-xl shadow-sm p-4 flex flex-col gap-4">
        <h2 id="ats-source" className="text-sm font-semibold">
          Resume to check
        </h2>
        <div role="group" aria-label="Resume source" className="flex flex-wrap gap-2">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={source === s.id}
              onClick={() => setSource(s.id)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border border-border ${
                source === s.id ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-accent'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <input ref={fileRef} type="file" accept={ACCEPT} aria-label="Resume file" className="sr-only" onChange={onFile} />

        {source === 'upload' && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="self-start px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Choose file
          </button>
        )}

        {source === 'history' &&
          (resumes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No saved resumes yet. Generate one in the Build page first.</p>
          ) : (
            <select aria-label="Saved resume" value={historyId} onChange={(e) => pickHistory(e.target.value)} className="w-full px-3 py-2 text-sm">
              <option value="" disabled>
                Choose a resume
              </option>
              {resumes.map((r: GeneratedResume) => (
                <option key={r.id} value={r.id}>
                  Generated {new Date(r.createdAt).toLocaleDateString()}
                </option>
              ))}
            </select>
          ))}

        {source === 'vault' && (
          <button
            type="button"
            onClick={scoreVault}
            disabled={busy}
            className="self-start px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Score my vault
          </button>
        )}

        <label className="flex flex-col gap-2 text-sm">
          Paste the job description (optional)
          <textarea value={jdInput} onChange={(e) => setJdInput(e.target.value)} rows={5} className="w-full px-3 py-2 text-sm" />
        </label>

        {progressText && (
          <p role="status" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {progressText}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      {!parsed || !result ? (
        <div className="text-center py-12 bg-card border border-border rounded-xl shadow-sm">
          <h2 className="text-xl font-semibold mb-2">No resume checked yet</h2>
          <p className="text-muted-foreground max-w-sm mx-auto">Choose a source above. Your file is read on this device.</p>
        </div>
      ) : (
        <>
          <section aria-labelledby="ats-score" className="bg-card border border-border rounded-xl shadow-sm p-6 flex flex-col gap-6">
            <div className="flex flex-wrap items-end gap-4">
              <p id="ats-score" className="text-5xl font-bold tabular-nums">
                {result.score}
              </p>
              <div>
                <p className="text-sm font-medium">Estimated ATS readiness</p>
                <p className="text-sm text-muted-foreground">{BAND_LABEL[result.band]}</p>
              </div>
            </div>

            <ul className="flex flex-col gap-3">
              {result.groups.map((g) => (
                <li key={g.id} className="flex flex-col gap-1">
                  <div className="flex justify-between text-sm">
                    <span>{g.label}</span>
                    <span className="text-muted-foreground">
                      {Math.round(g.score)}/{g.max}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={g.label}
                    aria-valuemin={0}
                    aria-valuemax={g.max}
                    aria-valuenow={Math.round(g.score)}
                    className="h-1.5 rounded-full bg-secondary overflow-hidden"
                  >
                    <div
                      className="h-full bg-primary transition-all"
                      style={{
                        width: `${g.max ? (g.score / g.max) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>

            {result.jdMatch && (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-medium">Job match: {result.jdMatch.percent}%</p>
                {result.jdMatch.matched.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs text-muted-foreground">Matched</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {result.jdMatch.matched.map((t) => (
                        <li key={t} className={`${chipClass} bg-secondary text-secondary-foreground`}>
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {result.jdMatch.missing.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs text-muted-foreground">Missing</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {result.jdMatch.missing.map((t) => (
                        <li key={t} className={`${chipClass} border border-border text-muted-foreground`}>
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="ats-checks" className="bg-card border border-border rounded-xl shadow-sm p-4">
            <h2 id="ats-checks" className="text-lg font-semibold">
              Checklist
            </h2>
            {failed.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3">No failed checks.</p>
            ) : (
              <ul className="flex flex-col">{failed.map(renderCheck)}</ul>
            )}
            {orphans.length > 0 && <ul className="flex flex-col">{orphans.map(renderCheck)}</ul>}

            {passed.length > 0 && (
              <details className="mt-3 border-t border-border pt-3">
                <summary className="cursor-pointer text-sm font-medium">Passed checks ({passed.length})</summary>
                <ul className="flex flex-col">{passed.map(renderCheck)}</ul>
              </details>
            )}
          </section>

          <AiAtsReview resumeText={parsed.lines.map((l) => l.text).join('\n')} jd={jd} profile={profile} />

          <AtsView parsed={parsed} />
        </>
      )}
    </div>
  );
}
