import { useMemo } from 'react';
import { useStore } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import { matchSkills, segmentTerms } from '../../lib/jobs/keywords';

/** Job description with matched/missing skills highlighted. Implemented by unit e5. */
export function JdHighlight({ job }: { job: Job }) {
  const profile = useStore((s) => s.profile);
  const jd = job.jd ?? '';
  const { matched, missing } = useMemo(() => matchSkills(jd, profile), [jd, profile]);
  const matchedSet = useMemo(() => new Set(matched), [matched]);
  const terms = useMemo(() => [...matched, ...missing], [matched, missing]);
  const paragraphs = jd.split('\n');

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        Matched {matched.length} / Missing {missing.length}
      </p>
      <div className="text-sm whitespace-pre-wrap leading-relaxed">
        {paragraphs.map((line, i) => (
          <p key={i} className="min-h-[1lh]">
            {segmentTerms(line, terms).map((seg, j) =>
              seg.term ? (
                <mark
                  key={j}
                  className={
                    matchedSet.has(seg.term)
                      ? 'bg-accent text-accent-foreground rounded-sm px-0.5'
                      : 'underline decoration-dashed underline-offset-4 text-muted-foreground'
                  }
                >
                  {seg.text}
                </mark>
              ) : (
                <span key={j}>{seg.text}</span>
              ),
            )}
          </p>
        ))}
      </div>
      {missing.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Missing from your vault</h3>
          <ul className="flex flex-wrap gap-2">
            {missing.map((term) => (
              <li key={term} className="rounded-full border border-border px-2.5 py-0.5 text-xs">
                {term}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
