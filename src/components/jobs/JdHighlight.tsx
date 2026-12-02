import type { Job } from '../../lib/jobs/types';

/** Job description with matched/missing skills highlighted. Implemented by unit e5. */
export function JdHighlight({ job }: { job: Job }) {
  return <p className="text-sm whitespace-pre-wrap">{job.jd}</p>;
}
