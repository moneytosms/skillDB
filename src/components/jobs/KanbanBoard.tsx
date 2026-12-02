import { useMemo } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { useDroppable } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { useStore } from "../../store/useStore";
import { getReminderDays, getStages } from "../../lib/jobs/stages";
import { isStale } from "../../lib/jobs/stale";
import { moveJob } from "../../lib/jobs/jobs";
import { useAllJobEvents } from "../../lib/jobs/useJobs";
import type { Job, JobViewProps, StageId } from "../../lib/jobs/types";
import { JobCard } from "./JobCard";

export type DropInput = {
  canceled: boolean;
  id: string;
  initialStage: StageId;
  initialIndex: number;
  /** sortable group after the drop (the stage the card sits in) */
  sourceStage: StageId;
  sourceIndex: number;
  /** column or card the drag ended over, when it is a stage column */
  targetStage?: StageId;
};

export type MoveRequest = { id: string; stage: StageId; index?: number };

/**
 * Turns a finished drag into a moveJob request, or null when nothing changed.
 * Dropping on an empty column has no sortable index, so the card goes to the end.
 */
export function resolveDrop(d: DropInput): MoveRequest | null {
  if (d.canceled) return null;
  const movedStage = d.sourceStage !== d.initialStage;
  const stage = movedStage ? d.sourceStage : (d.targetStage ?? d.sourceStage);
  const index = stage === d.sourceStage ? d.sourceIndex : undefined;
  if (stage === d.initialStage && index === d.initialIndex) return null;
  return { id: d.id, stage, index };
}

const colId = (stage: StageId) => `stage-${stage}`;

export function KanbanBoard({ jobs, onOpen }: JobViewProps) {
  const customStages = useStore((s) => s.preferences.jobStages);
  const stages = useMemo(() => getStages(), [customStages]);
  const events = useAllJobEvents();
  const terminal = stages.filter((s) => s.terminal).map((s) => s.id);
  const days = getReminderDays();

  const byStage = (stage: StageId): Job[] =>
    jobs.filter((j) => j.stage === stage).sort((a, b) => a.order - b.order);

  return (
    <section aria-label="Job board">
      <p className="text-xs text-muted-foreground mb-3">
        Space to pick up, arrows to move
      </p>
      <DragDropProvider
        onDragEnd={(e) => {
          const s = e.operation.source;
          if (!s || !isSortable(s)) return;
          const target = e.operation.target;
          const targetStage =
            target && stages.some((st) => st.id === String(target.id))
              ? String(target.id)
              : undefined;
          const req = resolveDrop({
            canceled: e.canceled,
            id: String(s.id),
            initialStage: String(s.initialGroup),
            initialIndex: s.initialIndex,
            sourceStage: String(s.group),
            sourceIndex: s.index,
            targetStage,
          });
          if (req) void moveJob(req.id, req.stage, req.index);
        }}
      >
        <div className="flex gap-4 overflow-x-auto pb-2">
          {stages.map((stage) => {
            const cards = byStage(stage.id);
            return (
              <Column
                key={stage.id}
                stageId={stage.id}
                label={stage.label}
                count={cards.length}
              >
                {cards.map((job, i) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    index={i}
                    stale={isStale(job, events, days, terminal)}
                    onOpen={onOpen}
                  />
                ))}
              </Column>
            );
          })}
        </div>
      </DragDropProvider>
    </section>
  );
}

function Column({
  stageId,
  label,
  count,
  children,
}: {
  stageId: StageId;
  label: string;
  count: number;
  children: React.ReactNode;
}) {
  const { ref } = useDroppable({ id: stageId, type: "column" });
  return (
    <section
      ref={ref}
      id={colId(stageId)}
      aria-labelledby={`${colId(stageId)}-title`}
      className="w-64 shrink-0 bg-card border border-border rounded-xl shadow-sm p-3 flex flex-col gap-2"
    >
      <header className="flex items-center justify-between px-1">
        <h2 id={`${colId(stageId)}-title`} className="text-sm font-semibold">
          {label}
        </h2>
        <span className="text-xs text-muted-foreground">{count}</span>
      </header>
      <ul className="flex flex-col gap-2 min-h-16">
        {count === 0 && (
          <li className="text-sm text-muted-foreground px-1 py-2">No jobs</li>
        )}
        {children}
      </ul>
    </section>
  );
}
