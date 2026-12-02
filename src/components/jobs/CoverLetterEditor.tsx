import { useEffect, useRef, useState } from 'react';
import { generateText } from 'ai';
import { Download, Loader2, Sparkles, Square } from 'lucide-react';
import type { ProfileData } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import type { CoverLetter } from '../../lib/coverLetter/types';
import { updateCoverLetter } from '../../lib/coverLetter/store';
import { buildContext, mergeFields, MERGE_FIELDS } from '../../lib/coverLetter/merge';
import { coverLetterPdf } from '../../lib/coverLetter/render';
import { aiErrorMessage, useAI } from '../../lib/ai';
import { runTask } from '../../lib/ai/tasks';
import { getModel } from '../../lib/ai/providers';
import { recordKeyUsage, recordUsage } from '../../lib/ai/usage';
import { NeedsModel, useHasModel } from '../NeedsModel';
import { Button } from '../ui/button';

const SAVE_DELAY_MS = 500;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'job';

/** Renders the letter with the job's merge context and downloads it as a PDF. */
export async function downloadCoverLetter(body: string, job: Job, profile: ProfileData) {
  const pdf = await coverLetterPdf({ body }, buildContext(profile, job));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  a.download = `cover-letter-${slug(job.company)}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const DRAFT_SYSTEM = 'You write concise, plain-language cover letters. You never invent facts about the candidate.';

function draftPrompt(job: Job, profile: ProfileData): string {
  return `Write a cover letter body for this job.

Company: {{company}}
Role: {{role}}

Job description:
"""
${job.jd?.trim() || 'No job description was given.'}
"""

Candidate summary:
"""
${profile.personalInfo.summary.trim() || 'No summary was given.'}
"""

Rules:
- Exactly 3 short paragraphs separated by one blank line.
- No greeting, no sign-off, no subject line.
- Use only facts from the candidate summary. Do not invent employers, numbers or tools.
- Plain sentences, no buzzwords.
- Use the {{company}} and {{role}} merge fields where you name them. Use no other placeholders.
- Return only the letter text.`;
}

async function draftWithModel(job: Job, profile: ProfileData, signal: AbortSignal): Promise<string> {
  return runTask('rewrite', async ({ provider, model, apiKey, keyId, baseURL, temperature, maxTokens, budget }) => {
    const result = await generateText({
      model: getModel(provider, model, apiKey, baseURL),
      instructions: DRAFT_SYSTEM,
      prompt: draftPrompt(job, profile),
      temperature: temperature ?? 0.6,
      maxOutputTokens: maxTokens,
      abortSignal: signal,
    });
    recordUsage(provider, model, result.totalUsage);
    recordKeyUsage(keyId, result.totalUsage, budget);
    return result.text.trim();
  });
}

const chipClass = 'px-2 py-0.5 text-xs font-mono';
const secondaryButton =
  'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent';

/** Edits one cover letter body: autosaves, inserts merge fields, previews, downloads the PDF, and offers an optional AI draft. */
export function CoverLetterEditor({
  letter,
  job,
  profile,
  onSaved,
}: {
  letter: CoverLetter;
  job: Job;
  profile: ProfileData;
  onSaved?: () => void;
}) {
  const [body, setBody] = useState(letter.body);
  const [status, setStatus] = useState<'saved' | 'saving'>('saved');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const savedBody = useRef(letter.body);
  const pendingBody = useRef<string | null>(null);
  const onSavedRef = useRef(onSaved);
  const hasModel = useHasModel('rewrite');
  const { run, stop, running } = useAI();

  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  // Autosave: one write per pause in typing.
  useEffect(() => {
    if (body === savedBody.current) return;
    pendingBody.current = body;
    setStatus('saving');
    const timer = setTimeout(() => {
      pendingBody.current = null;
      savedBody.current = body;
      void updateCoverLetter(letter.id, { body }).then(() => {
        setStatus('saved');
        onSavedRef.current?.();
      });
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [body, letter.id]);

  // Leaving before the debounce fires must not drop the last edit.
  useEffect(
    () => () => {
      if (pendingBody.current !== null) void updateCoverLetter(letter.id, { body: pendingBody.current });
    },
    [letter.id],
  );

  const ctx = buildContext(profile, job);
  const preview = mergeFields(body, ctx);

  const insert = (field: string) => {
    const token = `{{${field}}}`;
    const el = textareaRef.current;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? start;
    setBody(body.slice(0, start) + token + body.slice(end));
    setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const download = async () => {
    setError(null);
    setBusy(true);
    try {
      await downloadCoverLetter(body, job, profile);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'PDF compile failed');
    } finally {
      setBusy(false);
    }
  };

  const startDraft = async () => {
    setError(null);
    try {
      const text = await run((signal) => draftWithModel(job, profile, signal));
      if (text) setDraft(text);
    } catch (err) {
      setError(aiErrorMessage(err));
    }
  };

  const apply = () => {
    if (draft === null) return;
    setBody(draft);
    setDraft(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="cover-letter-body" className="text-sm font-semibold">
            Body
          </label>
          <span role="status" className="text-xs text-muted-foreground">
            {status === 'saving' ? 'Saving...' : 'Saved'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Merge fields">
          {MERGE_FIELDS.map((field) => (
            <Button
              key={field}
              type="button"
              size="sm"
              variant="outline"
              className={chipClass}
              onClick={() => insert(field)}
            >
              {`{{${field}}}`}
            </Button>
          ))}
        </div>
        <textarea
          id="cover-letter-body"
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={12}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm font-mono shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <p className="text-xs text-muted-foreground">
          Blank lines start a new paragraph. Merge fields fill in from your profile and this job.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Preview</h3>
        <div
          aria-label="Preview"
          className="rounded-md border border-border bg-muted/50 p-3 text-sm whitespace-pre-wrap"
        >
          {preview}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">AI draft</h3>
        {!hasModel ? (
          <NeedsModel feature="AI draft" />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void startDraft()}
                disabled={running}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {running ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                Draft with AI
              </button>
              {running && (
                <button type="button" onClick={stop} className={secondaryButton}>
                  <Square className="w-4 h-4" aria-hidden="true" /> Stop
                </button>
              )}
            </div>
            {draft !== null && (
              <div className="flex flex-col gap-2 rounded-md border border-dashed border-border p-3">
                <p className="text-xs text-muted-foreground">
                  AI draft. Check it before applying; it replaces the body above.
                </p>
                <p className="text-sm whitespace-pre-wrap">{draft}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={apply}>
                    Apply
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>
                    Discard
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div>
        <Button type="button" onClick={() => void download()} disabled={busy}>
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="w-4 h-4" aria-hidden="true" />
          )}
          Download PDF
        </Button>
      </div>
    </div>
  );
}
