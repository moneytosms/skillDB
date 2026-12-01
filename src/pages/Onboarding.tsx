import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, FileJson, FileText, Monitor, Moon, PenLine, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useStore, type ProfileData } from '../store/useStore';
import { detectImportText, type ImportPayload } from '../lib/exportData';
import { setSetting } from '../lib/storageGuard';
import type { Theme } from '../lib/theme';
import { useHasModel } from '../components/NeedsModel';
import { ImportReview } from '../components/ImportReview';
import { MagicImport } from '../components/profile/MagicImport';
import { PersonalInfoEditor } from '../components/profile/editors/PersonalInfoEditor';
import { ExperienceEditor } from '../components/profile/editors/ExperienceEditor';

const STEPS = ['Start', 'Review', 'Look and AI', 'Done'];

type Source = { kind: 'file'; text: string; payload: ImportPayload } | { kind: 'pdf' } | { kind: 'blank' };

const isEmpty = (p: ProfileData) =>
  !p.personalInfo.name && p.experience.length + p.projects.length + p.education.length + p.skills.length + p.miscellaneous.length === 0;

const finish = () => setSetting('onboardedAt', new Date().toISOString());

const card = 'bg-card border border-border rounded-xl shadow-sm';
const primary = 'inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50';
const secondary = 'inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent';

/** First-run guided setup: import or start blank, review, pick a look, done. Skippable, re-run from Settings > General. */
export default function Onboarding() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, applyImportResult } = useStore();
  const [step, setStep] = useState(0);
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openText = (text: string) => {
    const detected = detectImportText(text);
    if (detected.kind === 'invalid') {
      setError(detected.error);
      return;
    }
    setError(null);
    setSource({ kind: 'file', text, payload: detected.payload });
    setStep(1);
  };

  // The omnibox hands over a pasted backup or JSON Resume.
  const handedOver = (location.state as { importText?: string } | null)?.importText;
  useEffect(() => {
    if (handedOver) openText(handedOver);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the text handed over on arrival
  }, [handedOver]);

  const skip = async () => {
    await finish();
    navigate('/');
  };

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Set up your vault</h1>
          <p className="text-muted-foreground">Everything stays in this browser. Takes about two minutes, and you can change anything later.</p>
        </div>
        {step < 3 && (
          <button type="button" onClick={skip} className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline">
            Skip setup
          </button>
        )}
      </header>

      <ol className="flex gap-2 mb-8" aria-label="Setup progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className="flex-1">
            <div className={`h-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-secondary'}`} />
            <span className={`block mt-2 text-xs ${i === step ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && <StartStep onFile={openText} onPick={(s) => { setSource(s); setStep(1); }} error={error} />}

      {step === 1 && source && (
        <ReviewStep
          source={source}
          profile={profile}
          onApply={(next, payload) => {
            applyImportResult(next, { resumes: payload.resumes, preferences: payload.preferences });
            toast.success('Added to your vault. A snapshot was saved first.');
            setStep(2);
          }}
          onBack={() => setStep(0)}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && <LookStep onBack={() => setStep(1)} onNext={async () => { await finish(); setStep(3); }} />}

      {step === 3 && <DoneStep profile={profile} />}
    </div>
  );
}

function StartStep({ onFile, onPick, error }: { onFile: (text: string) => void; onPick: (s: Source) => void; error: string | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const hasExtract = useHasModel('extract');
  const option = `${card} p-5 text-left hover:bg-accent transition-colors flex gap-4 items-start disabled:opacity-50 disabled:pointer-events-none`;

  return (
    <section aria-labelledby="start-h">
      <h2 id="start-h" className="text-xl font-semibold mb-1">Where should we start?</h2>
      <p className="text-sm text-muted-foreground mb-4">Bring what you already have, or type it in step by step. Nothing is saved until you confirm.</p>
      <div className="grid gap-3">
        <button type="button" className={option} onClick={() => fileRef.current?.click()}>
          <FileJson size={22} className="text-muted-foreground shrink-0 mt-0.5" />
          <span>
            <span className="block font-medium">Import a file</span>
            <span className="block text-sm text-muted-foreground">A skillDB backup (.json) or a JSON Resume (resume.json). Works without AI.</span>
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          aria-label="Choose a backup or JSON Resume file"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onFile(await file.text());
          }}
        />
        <button type="button" className={option} disabled={!hasExtract} onClick={() => onPick({ kind: 'pdf' })}>
          <FileText size={22} className="text-muted-foreground shrink-0 mt-0.5" />
          <span>
            <span className="block font-medium">Import a PDF resume</span>
            <span className="block text-sm text-muted-foreground">
              {hasExtract ? 'AI reads your resume, then you review every change.' : 'Needs an AI model. Add a key in Settings > Providers & Keys, or start from scratch.'}
            </span>
          </span>
        </button>
        <button type="button" className={option} onClick={() => onPick({ kind: 'blank' })}>
          <PenLine size={22} className="text-muted-foreground shrink-0 mt-0.5" />
          <span>
            <span className="block font-medium">Start from scratch</span>
            <span className="block text-sm text-muted-foreground">Fill in your details and most recent role. Saved as you type.</span>
          </span>
        </button>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    </section>
  );
}

function ReviewStep({ source, profile, onApply, onBack, onNext }: {
  source: Source;
  profile: ProfileData;
  onApply: (next: ProfileData, payload: ImportPayload) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [reviewing, setReviewing] = useState(false);
  const nav = (next: React.ReactNode) => (
    <div className="flex justify-between mt-6">
      <button type="button" onClick={onBack} className={secondary}><ArrowLeft size={16} /> Back</button>
      {next}
    </div>
  );

  if (source.kind === 'pdf') {
    return (
      <section aria-labelledby="review-h">
        <h2 id="review-h" className="text-xl font-semibold mb-1">Import your PDF</h2>
        <p className="text-sm text-muted-foreground mb-4">Upload or paste your resume. You will see what changes before anything is saved.</p>
        <div className={card}><MagicImport /></div>
        {nav(<button type="button" onClick={onNext} className={primary}>Continue <ArrowRight size={16} /></button>)}
      </section>
    );
  }

  if (source.kind === 'blank') {
    return (
      <section aria-labelledby="review-h" className="space-y-6">
        <div>
          <h2 id="review-h" className="text-xl font-semibold mb-1">Who you are</h2>
          <p className="text-sm text-muted-foreground mb-4">Name and contact details head every resume. Saved as you type.</p>
          <div className={`${card} p-5`}><PersonalInfoEditor /></div>
        </div>
        <div>
          <h2 className="text-xl font-semibold mb-1">Your most recent role</h2>
          <p className="text-sm text-muted-foreground mb-4">Add one role with a few bullets. You can add the rest, projects and skills in your vault later.</p>
          <ExperienceEditor />
        </div>
        {nav(<button type="button" onClick={onNext} className={primary}>Continue <ArrowRight size={16} /></button>)}
      </section>
    );
  }

  const found = source.payload.profile;
  const apply = () => (isEmpty(profile) ? onApply(found, source.payload) : setReviewing(true));
  return (
    <section aria-labelledby="review-h">
      <h2 id="review-h" className="text-xl font-semibold mb-1">Check what we found</h2>
      <p className="text-sm text-muted-foreground mb-4">Your file on the left, what skillDB read from it on the right.</p>
      <div className="grid md:grid-cols-2 gap-4">
        <div className={`${card} p-4 min-w-0`}>
          <h3 className="text-sm font-medium mb-2">Source file</h3>
          <pre className="text-xs font-mono whitespace-pre-wrap break-words max-h-[28rem] overflow-auto text-muted-foreground">{source.text}</pre>
        </div>
        <div className={`${card} p-4 min-w-0`}>
          <h3 className="text-sm font-medium mb-2">What skillDB found</h3>
          <FoundSummary profile={found} />
          {(source.payload.apiKeys || source.payload.apiKeysEncrypted) && (
            <p className="mt-3 text-xs text-muted-foreground">The file has API keys. They are skipped here; import them from Settings &gt; Data &amp; Privacy.</p>
          )}
        </div>
      </div>
      {nav(<button type="button" onClick={apply} className={primary}><Check size={16} /> Add to my vault</button>)}
      {reviewing && (
        <ImportReview
          current={profile}
          incoming={found}
          defaultMode="merge"
          onApply={(next) => { setReviewing(false); onApply(next, source.payload); }}
          onCancel={() => setReviewing(false)}
        />
      )}
    </section>
  );
}

function FoundSummary({ profile }: { profile: ProfileData }) {
  const i = profile.personalInfo;
  const rows: [string, string[]][] = [
    ['Experience', profile.experience.map((e) => `${[e.role, e.company].filter(Boolean).join(' at ')} (${e.bullets.length} bullets)`)],
    ['Projects', profile.projects.map((p) => p.name)],
    ['Education', profile.education.map((e) => [e.degree, e.institution].filter(Boolean).join(', '))],
    ['Skills', profile.skills.map((s) => `${s.category}: ${s.items.length}`)],
    ['Other', profile.miscellaneous.map((m) => [m.type, m.title].filter(Boolean).join(': '))],
  ];
  return (
    <dl className="text-sm space-y-3">
      <div>
        <dt className="text-muted-foreground">Name and contact</dt>
        <dd>{[i.name, i.email, i.phone, i.location].filter(Boolean).join(' | ') || 'None found'}</dd>
      </div>
      {rows.map(([label, items]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label} ({items.length})</dt>
          {items.length > 0 && <dd><ul className="list-disc pl-5">{items.map((t, n) => <li key={n}>{t}</li>)}</ul></dd>}
        </div>
      ))}
    </dl>
  );
}

const THEMES: [Theme, typeof Sun, string][] = [['system', Monitor, 'Match system'], ['light', Sun, 'Light'], ['dark', Moon, 'Dark']];

function LookStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { preferences, updatePreferences } = useStore();
  return (
    <section aria-labelledby="look-h" className="space-y-6">
      <div>
        <h2 id="look-h" className="text-xl font-semibold mb-1">Pick a look</h2>
        <p className="text-sm text-muted-foreground mb-4">Changes right away. Also in Settings &gt; Appearance and Cmd+K.</p>
        <div className="grid grid-cols-3 gap-3" role="group" aria-label="Theme">
          {THEMES.map(([theme, Icon, label]) => (
            <button
              key={theme}
              type="button"
              aria-pressed={preferences.theme === theme}
              onClick={() => updatePreferences({ theme })}
              className={`${card} p-4 flex flex-col items-center gap-2 text-sm hover:bg-accent ${preferences.theme === theme ? 'ring-2 ring-ring' : ''}`}
            >
              <Icon size={20} /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className={`${card} p-5`}>
        <h3 className="font-medium mb-1">AI is optional</h3>
        <p className="text-sm text-muted-foreground mb-3">
          Your vault, editors, templates and exports work without it. A free Gemini or Groq key adds tailoring, bullet rewrites and PDF import. Keys stay in this browser.
        </p>
        <Link to="/settings/providers" className={secondary}>Add an AI key</Link>
      </div>
      <div className="flex justify-between">
        <button type="button" onClick={onBack} className={secondary}><ArrowLeft size={16} /> Back</button>
        <button type="button" onClick={onNext} className={primary}>Finish <ArrowRight size={16} /></button>
      </div>
    </section>
  );
}

function DoneStep({ profile }: { profile: ProfileData }) {
  const counts = [
    [profile.experience.length, 'roles'], [profile.projects.length, 'projects'], [profile.education.length, 'education entries'], [profile.skills.length, 'skill groups'],
  ] as const;
  return (
    <section aria-labelledby="done-h">
      <h2 id="done-h" className="text-xl font-semibold mb-1">Your vault is ready</h2>
      <p className="text-sm text-muted-foreground mb-4">
        {counts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`).join(', ') || 'Your details are saved'}. Next, pick one:
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        <Link to="/profile" className={`${card} p-5 hover:bg-accent`}>
          <span className="block font-medium">Fill in your vault</span>
          <span className="block text-sm text-muted-foreground">Projects, skills, education, and bullet tips.</span>
        </Link>
        <Link to="/builder" className={`${card} p-5 hover:bg-accent`}>
          <span className="block font-medium">Build a resume</span>
          <span className="block text-sm text-muted-foreground">Paste a job description and tailor.</span>
        </Link>
        <Link to="/" className={`${card} p-5 hover:bg-accent`}>
          <span className="block font-medium">Go to Home</span>
          <span className="block text-sm text-muted-foreground">Paste anything: a job post, a bullet, a repo link.</span>
        </Link>
      </div>
    </section>
  );
}
