import { useMemo } from 'react';
import { analyzeJd } from '../../lib/ats/jdAnalyze';

const SENIORITY_LABEL: Record<string, string> = {
  intern: 'Intern',
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  staff: 'Staff / Lead',
  unknown: 'Level not stated',
};

/** Deterministic read of a job description: level, requirements, soft skills and red flags. */
export function JdAnalysis({ jd }: { jd: string }) {
  const analysis = useMemo(() => analyzeJd(jd), [jd]);

  if (!jd.trim()) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{SENIORITY_LABEL[analysis.seniority]}</span>
        {analysis.yearsRequired !== undefined && (
          <span className="text-muted-foreground">{analysis.yearsRequired}+ years asked</span>
        )}
        {analysis.degree && <span className="text-muted-foreground">Degree: {analysis.degree}</span>}
      </div>

      <ChipGroup title="Required" items={analysis.required} />
      <ChipGroup title="Preferred" items={analysis.preferred} />
      <ChipGroup title="Soft skills" items={analysis.softSkills} />

      {analysis.redFlags.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Red flags</h3>
          <ul className="flex flex-col gap-2">
            {analysis.redFlags.map((f) => (
              <li key={f.id} className="text-sm">
                <span className="font-medium text-destructive">{f.label}</span>
                <span className="text-muted-foreground"> {f.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ChipGroup({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item} className="rounded-full border border-border px-2.5 py-0.5 text-xs">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
