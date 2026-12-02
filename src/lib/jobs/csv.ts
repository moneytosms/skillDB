import type { Job } from "./types";

export type JobColumnId =
  | "company"
  | "role"
  | "stage"
  | "location"
  | "remote"
  | "salary"
  | "priority"
  | "source"
  | "tags"
  | "nextAction"
  | "updated";

export type JobColumn = { id: JobColumnId; label: string };

export const JOB_COLUMNS: JobColumn[] = [
  { id: "company", label: "Company" },
  { id: "role", label: "Role" },
  { id: "stage", label: "Stage" },
  { id: "location", label: "Location" },
  { id: "remote", label: "Remote" },
  { id: "salary", label: "Salary" },
  { id: "priority", label: "Priority" },
  { id: "source", label: "Source" },
  { id: "tags", label: "Tags" },
  { id: "nextAction", label: "Next action" },
  { id: "updated", label: "Updated" },
];

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/** "120k-150k USD", "120k+", "up to 150k USD" style text; '' when no salary. */
export function formatSalary(job: Job): string {
  const { salaryMin: min, salaryMax: max, currency } = job;
  if (min == null && max == null) return "";
  const cur = currency ? ` ${currency}` : "";
  if (min != null && max != null) return `${k(min)}-${k(max)}${cur}`;
  return min != null ? `${k(min)}+${cur}` : `${k(max!)}${cur}`;
}

/** Plain text for one job cell. The table and the CSV both use this, so they always agree. */
export function jobCellText(
  job: Job,
  id: JobColumnId,
  stageLabel: (stageId: string) => string,
): string {
  switch (id) {
    case "company":
      return job.company;
    case "role":
      return job.role;
    case "stage":
      return stageLabel(job.stage);
    case "location":
      return job.location ?? "";
    case "remote":
      return job.remote ?? "";
    case "salary":
      return formatSalary(job);
    case "priority":
      return job.priority != null ? String(job.priority) : "";
    case "source":
      return job.source ?? "";
    case "tags":
      return job.tags.join(", ");
    case "nextAction":
      return job.nextAction?.text ?? "";
    case "updated":
      return job.updatedAt.slice(0, 10);
  }
}

/** Spreadsheet formulas start with one of these; prefix them so they stay text. */
const FORMULA_START = /^[=+\-@]/;

export function csvCell(value: string): string {
  const guarded = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(guarded)
    ? `"${guarded.replace(/"/g, '""')}"`
    : guarded;
}

/**
 * CSV for the given rows and columns (already filtered and sorted by the caller).
 * Header row holds column labels. RFC 4180: CRLF line ends, quoted fields.
 */
export function jobsToCsv(
  jobs: Job[],
  columns: JobColumn[],
  stageLabel: (stageId: string) => string,
): string {
  const lines = [columns.map((c) => csvCell(c.label))];
  for (const job of jobs)
    lines.push(columns.map((c) => csvCell(jobCellText(job, c.id, stageLabel))));
  return lines.map((cells) => cells.join(",") + "\r\n").join("");
}
