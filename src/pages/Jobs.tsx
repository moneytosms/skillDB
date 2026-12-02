import { useState } from 'react';
import { JobsCalendar } from '../components/jobs/JobsCalendar';
import { JobsTable } from '../components/jobs/JobsTable';
import { JobSheet } from '../components/jobs/JobSheet';
import { JobStats } from '../components/jobs/JobStats';
import { KanbanBoard } from '../components/jobs/KanbanBoard';
import { useJobs } from '../lib/jobs/useJobs';
import { useStore } from '../store/useStore';

const VIEWS = { board: KanbanBoard, table: JobsTable, calendar: JobsCalendar, stats: JobStats } as const;
const LABELS = { board: 'Board', table: 'Table', calendar: 'Calendar', stats: 'Stats' } as const;

/** Page shell: view switch + live jobs. Unit e2 adds the add-job button/form here. */
export default function Jobs() {
  const jobs = useJobs();
  const view = useStore((s) => s.preferences.jobsView) ?? 'board';
  const [openId, setOpenId] = useState<string | null>(null);
  const View = VIEWS[view];
  return (
    <div className="p-4 sm:p-8 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Jobs</h1>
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
      <View jobs={jobs} onOpen={setOpenId} />
      <JobSheet jobId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
