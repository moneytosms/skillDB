import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from "@tanstack/react-table/legacy";
import type { SortingState } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { getStages } from "../../lib/jobs/stages";
import {
  JOB_COLUMNS,
  jobCellText,
  jobsToCsv,
  type JobColumnId,
} from "../../lib/jobs/csv";
import type { Job, JobViewProps } from "../../lib/jobs/types";
import { ColumnPicker } from "./ColumnPicker";

const ROW_HEIGHT = 44;

type Item =
  | { kind: "group"; stageId: string; label: string; count: number }
  | { kind: "row"; job: Job };

/** Sort key per column. Text columns sort by their displayed text; the rest by value. */
const sortValue = (
  job: Job,
  id: JobColumnId,
  stageIndex: (stageId: string) => number,
): string | number => {
  switch (id) {
    case "stage":
      return stageIndex(job.stage);
    case "priority":
      return job.priority ?? 4;
    case "salary":
      return job.salaryMin ?? job.salaryMax ?? 0;
    case "updated":
      return Date.parse(job.updatedAt);
    default:
      return jobCellText(job, id, () => "");
  }
};

function downloadCsv(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const today = () => new Date().toISOString().slice(0, 10);

export function JobsTable({ jobs, onOpen }: JobViewProps) {
  const stages = getStages();
  const stageLabel = (id: string) =>
    stages.find((s) => s.id === id)?.label ?? id;
  const stageIndex = (id: string) => {
    const i = stages.findIndex((s) => s.id === id);
    return i === -1 ? stages.length : i;
  };

  const [sorting, setSorting] = useState<SortingState>([]);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [text, setText] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [grouped, setGrouped] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = text.trim().toLowerCase();
    return jobs.filter((j) => {
      if (stageFilter && j.stage !== stageFilter) return false;
      if (!q) return true;
      const hay = [
        j.company,
        j.role,
        j.location,
        j.source,
        j.tags.join(" "),
        j.nextAction?.text,
        stageLabel(j.stage),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    // stageLabel depends on the stages list; recomputed each render, cheap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, text, stageFilter, stages]);

  const columns = useMemo<LegacyColumnDef<Job, unknown>[]>(
    () =>
      JOB_COLUMNS.map((c) => ({
        id: c.id,
        header: c.label,
        accessorFn: (job: Job) => sortValue(job, c.id, stageIndex),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stages],
  );

  const table = useLegacyTable<Job>({
    data: filtered,
    columns,
    state: { sorting, columnVisibility: visible },
    onSortingChange: setSorting,
    enableSortingRemoval: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const visibleColumns = table.getVisibleLeafColumns();

  // Filtered + sorted jobs in display order, groups ignored (export uses this too).
  // Grouped: stages in board order, each stage keeps the sort order inside it.
  const sortedJobs = table.getRowModel().rows.map((r) => r.original);
  const ordered: Job[] = grouped
    ? [...new Set(sortedJobs.map((j) => j.stage))]
        .sort((a, b) => stageIndex(a) - stageIndex(b))
        .flatMap((id) => sortedJobs.filter((j) => j.stage === id))
    : sortedJobs;

  const items: Item[] = (() => {
    if (!grouped) return ordered.map((job) => ({ kind: "row", job }));
    const counts = new Map<string, number>();
    for (const j of ordered)
      counts.set(j.stage, (counts.get(j.stage) ?? 0) + 1);
    const out: Item[] = [];
    let last: string | null = null;
    for (const job of ordered) {
      if (job.stage !== last) {
        last = job.stage;
        out.push({
          kind: "group",
          stageId: job.stage,
          label: stageLabel(job.stage),
          count: counts.get(job.stage) ?? 0,
        });
      }
      if (!collapsed.has(job.stage)) out.push({ kind: "row", job });
    }
    return out;
  })();

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });
  const virtualItems = virtualizer.getVirtualItems();
  const paddingTop = virtualItems.length ? virtualItems[0].start : 0;
  const paddingBottom = virtualItems.length
    ? virtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end
    : 0;

  const exportCsv = () => {
    const cols = visibleColumns.map((c) =>
      JOB_COLUMNS.find((j) => j.id === c.id)!,
    );
    downloadCsv(
      jobsToCsv(ordered, cols, stageLabel),
      `skilldb-jobs-${today()}.csv`,
    );
  };

  const toggleGroup = (stageId: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(stageId)) next.delete(stageId);
      else next.add(stageId);
      return next;
    });

  const colCount = Math.max(visibleColumns.length, 1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          aria-label="Filter jobs"
          placeholder="Filter by company, role, tag..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-48 px-3 py-2 text-sm rounded-lg border border-border bg-card"
        />
        <select
          aria-label="Filter by stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-border bg-card"
        >
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={grouped}
            onChange={(e) => setGrouped(e.target.checked)}
          />
          Group by stage
        </label>
        <ColumnPicker
          columns={JOB_COLUMNS.map((c) => ({
            id: c.id,
            label: c.label,
            locked: c.id === "company",
          }))}
          visible={visible}
          onToggle={(id, shown) =>
            setVisible((prev) => ({ ...prev, [id]: shown }))
          }
        />
        <button
          type="button"
          onClick={exportCsv}
          className="px-3 py-1.5 text-sm rounded-lg bg-primary text-primary-foreground"
        >
          Export CSV
        </button>
      </div>

      <div
        ref={scrollRef}
        className="max-h-[70vh] overflow-auto rounded-xl border border-border bg-card shadow-sm"
      >
        <table className="w-full text-sm">
          <thead>
            <tr>
              {visibleColumns.map((column) => {
                const sorted = column.getIsSorted();
                const label = JOB_COLUMNS.find(
                  (c) => c.id === column.id,
                )!.label;
                const Icon =
                  sorted === "asc"
                    ? ArrowUp
                    : sorted === "desc"
                      ? ArrowDown
                      : ArrowUpDown;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : "none"
                    }
                    className="sticky top-0 z-10 bg-card border-b border-border px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => column.toggleSorting()}
                      className="inline-flex items-center gap-1"
                    >
                      {label}
                      <Icon aria-hidden className="size-3.5" />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {paddingTop > 0 && (
              <tr aria-hidden>
                <td colSpan={colCount} style={{ height: paddingTop }} />
              </tr>
            )}
            {virtualItems.map((v) => {
              const item = items[v.index];
              if (item.kind === "group") {
                const open = !collapsed.has(item.stageId);
                return (
                  <tr key={`group-${item.stageId}`} className="bg-secondary">
                    <td colSpan={colCount} className="px-3 py-2 font-medium">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleGroup(item.stageId)}
                        className="text-left"
                      >
                        {item.label} ({item.count})
                      </button>
                    </td>
                  </tr>
                );
              }
              const job = item.job;
              return (
                <tr
                  key={job.id}
                  tabIndex={0}
                  onClick={() => onOpen(job.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onOpen(job.id);
                  }}
                  className="border-b border-border cursor-pointer hover:bg-secondary focus-visible:outline-none focus-visible:bg-secondary"
                >
                  {visibleColumns.map((column) => (
                    <td
                      key={column.id}
                      className="px-3 py-2 max-w-xs truncate whitespace-nowrap"
                    >
                      {jobCellText(job, column.id as JobColumnId, stageLabel)}
                    </td>
                  ))}
                </tr>
              );
            })}
            {paddingBottom > 0 && (
              <tr aria-hidden>
                <td colSpan={colCount} style={{ height: paddingBottom }} />
              </tr>
            )}
          </tbody>
        </table>
        {items.length === 0 && (
          <p className="px-3 py-6 text-sm text-muted-foreground">
            No jobs match these filters.
          </p>
        )}
      </div>
    </div>
  );
}
