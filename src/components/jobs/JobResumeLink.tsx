import { Link, useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';

/** Tailored resume link + "Tailor for this job" action on the card sheet. Implemented by unit e5. */
export function JobResumeLink({ job }: { job: Job }) {
  const resumes = useStore((s) => s.resumes);
  const navigate = useNavigate();
  const resume = job.resumeId ? resumes.find((r) => r.id === job.resumeId) : undefined;

  if (!resume) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Tailored resume</h3>
        <p className="text-sm text-muted-foreground">No resume tailored for this job yet.</p>
        <button
          type="button"
          onClick={() => navigate('/builder', { state: { jobId: job.id, jobDescription: job.jd ?? '' } })}
          className="self-start inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent"
        >
          <FileText className="w-4 h-4" /> Tailor for this job
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Tailored resume</h3>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3">
        <div className="flex flex-col gap-0.5 text-sm">
          <span>Saved {new Date(resume.createdAt).toLocaleDateString()}</span>
          {job.atsScore !== undefined && (
            <span className="text-xs text-muted-foreground">ATS estimate {job.atsScore}</span>
          )}
        </div>
        <Link
          to="/builder"
          state={{ jobId: job.id, resumeId: resume.id }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent"
        >
          <FileText className="w-4 h-4" /> Open resume
        </Link>
      </div>
    </section>
  );
}
