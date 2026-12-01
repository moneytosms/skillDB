import type { ReactNode } from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';
import type { ParsedResume } from '../../lib/parse';

const confidenceLabel = (c: number) => (c >= 0.75 ? 'High' : c >= 0.4 ? 'Medium' : 'Low');

function Chip({ value }: { value: number }) {
  return (
    <span className="text-xs px-2 py-0.5 rounded-full border border-border bg-secondary text-secondary-foreground">{confidenceLabel(value)}</span>
  );
}

function Section({ title, confidence, children }: { title: string; confidence: number; children: ReactNode }) {
  return (
    <section className="border-t border-border first:border-t-0 pt-4 first:pt-0">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Chip value={confidence} />
      </div>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2 text-sm min-w-0">
      <dt className="w-20 shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`break-words min-w-0 ${value ? '' : 'text-muted-foreground'}`}>{value || 'Not found'}</dd>
    </div>
  );
}

/** "What an ATS sees": extracted fields beside the raw text in reading order, plus parsing flags. */
export function AtsView({ parsed }: { parsed: ParsedResume }) {
  const { profile, confidence, flags, lines } = parsed;
  const p = profile.personalInfo;
  const skillCount = profile.skills.reduce((n, s) => n + s.items.length, 0);

  return (
    <section aria-labelledby="ats-h" className="mb-6 space-y-4">
      <div>
        <h2 id="ats-h" className="text-lg font-semibold">
          What an ATS sees
        </h2>
        <p className="text-sm text-muted-foreground">Check that the fields and the text order match your resume before you import.</p>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-sm p-4">
        {flags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No parsing problems found.</p>
        ) : (
          <ul className="space-y-2">
            {flags.map((f) => (
              <li key={f.id} className={`flex gap-2 text-sm ${f.severity === 'error' ? 'text-destructive' : ''}`}>
                {f.severity === 'error' ? (
                  <XCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-muted-foreground" aria-hidden="true" />
                )}
                <span>{f.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="bg-card border border-border rounded-xl shadow-sm p-4 space-y-4 min-w-0">
          <Section title="Contact" confidence={confidence.profile}>
            <dl className="space-y-1">
              <Field label="Name" value={p.name} />
              <Field label="Email" value={p.email} />
              <Field label="Phone" value={p.phone} />
              <Field label="Location" value={p.location} />
              <Field label="LinkedIn" value={p.linkedin} />
              <Field label="GitHub" value={p.github} />
              <Field label="Website" value={p.website} />
            </dl>
          </Section>

          <Section title="Experience" confidence={confidence.experience}>
            {profile.experience.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not found</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {profile.experience.map((e) => (
                  <li key={e.id} className="break-words">
                    <span className="font-medium">{[e.role, e.company].filter(Boolean).join(' at ') || 'Untitled role'}</span>
                    <span className="block text-muted-foreground">
                      {[e.startDate, e.current ? 'Present' : e.endDate].filter(Boolean).join(' - ') || 'No dates'} · {e.bullets.length} bullets
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Education" confidence={confidence.education}>
            {profile.education.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not found</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {profile.education.map((e) => (
                  <li key={e.id} className="break-words">
                    {[e.degree, e.institution].filter(Boolean).join(', ') || 'Untitled entry'}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Projects" confidence={confidence.projects}>
            <p className="text-sm">{profile.projects.length} found</p>
          </Section>

          <Section title="Skills" confidence={confidence.skills}>
            <p className="text-sm">
              {profile.skills.length} groups, {skillCount} skills
            </p>
          </Section>

          <Section title="Other" confidence={confidence.misc}>
            <p className="text-sm">{profile.miscellaneous.length} found</p>
          </Section>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm p-4 min-w-0">
          <h3 className="text-sm font-semibold mb-2">Raw text, in reading order</h3>
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">No text found in this file.</p>
          ) : (
            <div className="font-mono text-xs whitespace-pre-wrap break-words max-h-[28rem] overflow-auto">
              {lines.map((line, i) => (
                <div key={i}>
                  {i > 0 && line.page !== lines[i - 1].page && <span className="block my-2 text-muted-foreground">Page {line.page}</span>}
                  <span className="block">{line.text || ' '}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
