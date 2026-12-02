import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button } from '../ui/button';
import { dueDateKey, jobsToIcs } from '../../lib/jobs/ics';
import type { Job, JobViewProps } from '../../lib/jobs/types';
import { cn } from '../../lib/utils';

const WEEK_OPTS = { weekStartsOn: 1 } as const;

export function JobsCalendar({ jobs, onOpen }: JobViewProps) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const days = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(month, WEEK_OPTS),
        end: endOfWeek(endOfMonth(month), WEEK_OPTS),
      }),
    [month],
  );

  const { byDay, undated } = useMemo(() => {
    const map = new Map<string, Job[]>();
    let none = 0;
    for (const job of jobs) {
      const due = job.nextAction?.due;
      const key = due ? dueDateKey(due) : null;
      if (!key) {
        none += 1;
        continue;
      }
      const list = map.get(key) ?? [];
      list.push(job);
      map.set(key, list);
    }
    return { byDay: map, undated: none };
  }, [jobs]);

  const exportIcs = () => {
    const url = URL.createObjectURL(new Blob([jobsToIcs(jobs)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skilldb-jobs.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className="bg-card border border-border rounded-xl shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous month"
            onClick={() => setMonth((m) => subMonths(m, 1))}
          >
            <ChevronLeft />
          </Button>
          <h2 className="min-w-40 text-center text-base font-semibold">{format(month, 'MMMM yyyy')}</h2>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next month"
            onClick={() => setMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
            Today
          </Button>
        </div>
        <Button variant="outline" size="sm" onClick={exportIcs}>
          <Download />
          Export .ics
        </Button>
      </div>

      <div className="grid grid-cols-7 border-b border-border text-xs text-muted-foreground">
        {days.slice(0, 7).map((d) => (
          <div key={d.toISOString()} className="px-2 py-2">
            {format(d, 'EEE')}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const items = byDay.get(key) ?? [];
          return (
            <div
              key={key}
              data-date={key}
              className={cn(
                'min-h-24 border-b border-r border-border p-2',
                !isSameMonth(day, month) && 'bg-secondary/40 text-muted-foreground',
              )}
            >
              <div
                className={cn(
                  'mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs',
                  isToday(day) && 'bg-primary text-primary-foreground',
                )}
              >
                {format(day, 'd')}
              </div>
              <div className="space-y-1">
                {items.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => onOpen(job.id)}
                    className="block w-full truncate rounded-md bg-secondary px-2 py-1 text-left text-xs hover:bg-secondary/80 focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none"
                  >
                    {job.company}: {job.nextAction?.text}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {undated > 0 && (
        <p className="p-4 text-sm text-muted-foreground">
          {undated} {undated === 1 ? 'job has' : 'jobs have'} no next action date, so{' '}
          {undated === 1 ? 'it is' : 'they are'} not shown here.
        </p>
      )}
    </div>
  );
}
