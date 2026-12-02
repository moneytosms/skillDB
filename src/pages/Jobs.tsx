import { useState } from 'react';
import { Plus } from 'lucide-react';
import { JobForm } from '../components/jobs/JobForm';
import { JobsCalendar } from '../components/jobs/JobsCalendar';
import { JobsTable } from '../components/jobs/JobsTable';
import { JobSheet } from '../components/jobs/JobSheet';
import { JobStats } from '../components/jobs/JobStats';
import { KanbanBoard } from '../components/jobs/KanbanBoard';
import { useJobs } from '../lib/jobs/useJobs';
import { useStore } from '../store/useStore';

const VIEWS = { board: KanbanBoard, table: JobsTable, calendar: JobsCalendar, stats: JobStats } as const;
const LABELS = { board: 'Board', table: 'Table', calendar: 'Calendar', stats: 'Stats' } as const;

/** Page shell: view switch, add-job form and live jobs. */
export default function Jobs() {
  const jobs = useJobs();
  const view = useStore((s) => s.preferences.jobsView) ?? 'board';
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const View = VIEWS[view];
  const emptyBoard = view === 'board' && jobs.length === 0;
  return (
    <div className="p-4 sm:p-8 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Jobs</h1>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" /> Add job
          </button>
          <div role="tablist" aria-label="Jobs view" className="flex gap-1">
            {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => useStore.getState().updatePreferences({ jobsView: v })}
                className={`px-3 py-1.5 text-sm rounded-lg ${view === v ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
              >
                {LABELS[v]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {emptyBoard ? (
        <div className="bg-card border border-border rounded-xl shadow-sm p-6 flex flex-col gap-3 items-start">
          <p className="text-sm text-muted-foreground">
            No jobs yet. Add a job you want to apply to, or paste its description and the fields fill in.
          </p>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" /> Add job
          </button>
        </div>
      ) : (
        <View jobs={jobs} onOpen={setOpenId} />
      )}
      {adding && <JobForm onClose={() => setAdding(false)} />}
      <JobSheet jobId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
