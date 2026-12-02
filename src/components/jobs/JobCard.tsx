import { useSortable } from "@dnd-kit/react/sortable";
import { ExternalLink } from "lucide-react";
import type { Job } from "../../lib/jobs/types";

const REMOTE_LABEL = {
  onsite: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
} as const;

export function formatSalary(
  job: Pick<Job, "salaryMin" | "salaryMax" | "currency">,
): string {
  const { salaryMin, salaryMax, currency } = job;
  if (salaryMin === undefined && salaryMax === undefined) return "";
  const range = [salaryMin, salaryMax]
    .filter((n): n is number => n !== undefined)
    .map((n) => n.toLocaleString("en-US"))
    .join(" to ");
  return currency ? `${currency} ${range}` : range;
}

/** One card on the board. The focusable card body is the drag handle; the Open button opens the sheet. */
export function JobCard({
  job,
  group,
  index,
  stale,
  onOpen,
}: {
  job: Job;
  /** Column the card currently sits in (follows the drag, not job.stage). */
  group: string;
  index: number;
  stale: boolean;
  onOpen: (jobId: string) => void;
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id: job.id,
    index,
    group,
    type: "item",
    accept: "item",
  });
  const place = [
    job.remote ? REMOTE_LABEL[job.remote] : undefined,
    job.location,
  ]
    .filter(Boolean)
    .join(" · ");
  const salary = formatSalary(job);

  return (
    <li
      ref={ref}
      className={`rounded-lg bg-secondary border border-border ${isDragging ? "opacity-60" : ""}`}
    >
      <div
        ref={handleRef}
        tabIndex={0}
        aria-label={`${job.company}, ${job.role}`}
        aria-describedby={`job-hint-${job.id}`}
        className="p-3 flex flex-col gap-1.5 cursor-grab focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{job.company}</p>
            <p className="text-sm text-muted-foreground truncate">{job.role}</p>
          </div>
          <button
            type="button"
            aria-label={`Open ${job.company}`}
            onClick={() => onOpen(job.id)}
            className="p-1 text-muted-foreground hover:text-foreground"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
        {place && (
          <p className="text-xs text-muted-foreground truncate">{place}</p>
        )}
        {salary && <p className="text-xs text-muted-foreground">{salary}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {stale && (
            <span className="px-2 py-0.5 rounded-md border border-border text-xs text-muted-foreground">
              Stale
            </span>
          )}
          {job.priority && (
            <span className="px-2 py-0.5 rounded-md border border-border text-xs text-muted-foreground">
              Priority {job.priority}
            </span>
          )}
          {job.tags.map((t) => (
            <span
              key={t}
              className="px-2 py-0.5 rounded-md border border-border text-xs text-muted-foreground"
            >
              {t}
            </span>
          ))}
        </div>
        {job.nextAction && (
          <p className="text-xs">
            <span className="text-muted-foreground">Next: </span>
            {job.nextAction.text}
            {job.nextAction.due && (
              <span className="text-muted-foreground">
                {" "}
                (due {job.nextAction.due})
              </span>
            )}
          </p>
        )}
        <span id={`job-hint-${job.id}`} className="sr-only">
          Space to pick up, arrows to move
        </span>
      </div>
    </li>
  );
}
