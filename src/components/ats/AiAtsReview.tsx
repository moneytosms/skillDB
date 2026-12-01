import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Sparkles, Square } from 'lucide-react';
import type { ProfileData } from '../../store/useStore';
import { aiErrorMessage, reviewResumeForAts, useAI, type AtsReview } from '../../lib/ai';
import { NeedsModel, useHasModel } from '../NeedsModel';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** A suggestion's bullet target: the model's when it exists in the profile, else the bullet whose text matches `original`. */
function bulletTarget(profile: ProfileData, target: string, original: string): string {
  const all = profile.experience.flatMap((e) => e.bullets.map((b) => ({ target: `experience/${e.id}/bullets/${b.id}`, text: norm(b.text) })));
  if (target && all.some((b) => b.target === target)) return target;
  const o = norm(original);
  if (!o) return '';
  return all.find((b) => b.text === o)?.target ?? all.find((b) => b.text && (b.text.includes(o) || o.includes(b.text)))?.target ?? '';
}

const secondaryButton =
  'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent';

/** Optional model review of a resume. Kept apart from the deterministic score and never writes to the store. */
export function AiAtsReview({ resumeText, jd, profile }: { resumeText: string; jd?: string; profile: ProfileData }) {
  const hasModel = useHasModel('ats-review');
  const { run, stop, running } = useAI();
  const [review, setReview] = useState<AtsReview | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!hasModel) return <NeedsModel feature="AI review" />;

  const start = async () => {
    setError(null);
    try {
      const result = await run((signal) => reviewResumeForAts({ resumeText, jd: jd?.trim() || undefined, signal }));
      if (result) setReview(result);
    } catch (err) {
      setError(aiErrorMessage(err));
    }
  };

  const recruiter = review?.recruiterView;

  return (
    <section aria-labelledby="ai-review" className="bg-card border border-dashed border-border rounded-xl shadow-sm p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ai-review" className="text-lg font-semibold inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-muted-foreground" aria-hidden="true" /> AI review
            <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-border text-muted-foreground">AI</span>
          </h2>
          <p className="text-sm text-muted-foreground mt-1">Model opinion, not part of the score above. Check before applying.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={start}
            disabled={running || !resumeText.trim()}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {running && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {review ? 'Run AI review again' : 'Run AI review'}
          </button>
          {running && (
            <button type="button" onClick={stop} className={secondaryButton}>
              <Square className="w-4 h-4" aria-hidden="true" /> Stop
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {review && (
        <>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Semantic match</h3>
            {jd?.trim() ? (
              <>
                <p className="text-sm">
                  <span className="font-medium tabular-nums">{Math.round(review.semanticMatch.score)}/100</span>
                  {review.semanticMatch.summary && <span className="text-muted-foreground"> {review.semanticMatch.summary}</span>}
                </p>
                {review.semanticMatch.gaps.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs text-muted-foreground">Gaps</p>
                    <ul className="list-disc ml-5 text-sm flex flex-col gap-1">
                      {review.semanticMatch.gaps.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Paste a job description above to get a semantic match.</p>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Rewrite suggestions</h3>
            {review.suggestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No suggestions.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {review.suggestions.map((s, i) => {
                  const target = bulletTarget(profile, s.target, s.original);
                  return (
                    <li key={i} className="flex flex-col gap-1.5 text-sm">
                      <p className="text-muted-foreground break-words">
                        <span className="font-medium text-foreground">Original: </span>
                        {s.original}
                      </p>
                      <p className="break-words">
                        <span className="font-medium">Rewrite: </span>
                        {s.rewrite}
                      </p>
                      {s.why && <p className="text-xs text-muted-foreground">{s.why}</p>}
                      {target && (
                        <Link
                          to={`/profile?section=experience&focus=${target}`}
                          className="self-start text-sm underline underline-offset-4 text-muted-foreground hover:text-foreground"
                        >
                          Open in Vault
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {recruiter?.applies && recruiter.categories.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Recruiter view</h3>
              <ul className="flex flex-col gap-2">
                {recruiter.categories.map((c) => (
                  <li key={c.name} className="flex flex-col gap-0.5 text-sm">
                    <div className="flex justify-between gap-2">
                      <span>{c.name}</span>
                      <span className="tabular-nums text-muted-foreground">{Math.round(c.rating)}/5</span>
                    </div>
                    {c.note && <p className="text-xs text-muted-foreground">{c.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
