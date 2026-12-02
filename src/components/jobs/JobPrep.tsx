import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate } from 'react-router-dom';
import { db } from '../../lib/db';
import { createThread, updateThread, type Thread } from '../../lib/chat/threads';
import type { Job } from '../../lib/jobs/types';
import { Markdown } from '../chat/Markdown';
import { Button } from '../ui/button';

/** Threads linked to this job (Thread.jobId), newest first. */
function useJobThreads(jobId: string): Thread[] {
  const [threads, setThreads] = useState<Thread[]>([]);
  useEffect(() => {
    const sub = liveQuery(async () =>
      (await db.threads.filter((t) => t.jobId === jobId).toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    ).subscribe({ next: setThreads, error: () => {} });
    return () => sub.unsubscribe();
  }, [jobId]);
  return threads;
}

/** Prep threads and mock interview summaries linked to this job (Thread.jobId), plus a "Prep with Coach" action. Implemented by unit e6. */
export function JobPrep({ job }: { job: Job }) {
  const navigate = useNavigate();
  const threads = useJobThreads(job.id);

  const prep = async () => {
    const thread = await createThread('coach', `Prep: ${job.company} - ${job.role}`);
    await updateThread(thread.id, { jobId: job.id });
    navigate('/chat');
  };

  const open = async (thread: Thread) => {
    await updateThread(thread.id, {});
    navigate('/chat');
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Prep</h3>
        <Button size="sm" variant="outline" onClick={() => void prep()}>
          Prep with Coach
        </Button>
      </div>
      {threads.length === 0 ? (
        <p className="text-xs text-muted-foreground">No prep chats for this job yet.</p>
      ) : (
        <ul className="space-y-2">
          {threads.map((t) => (
            <li key={t.id} className="rounded-md border p-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm truncate">{t.title}</span>
                <Button size="sm" variant="ghost" onClick={() => void open(t)} aria-label={`Open ${t.title}`}>
                  Open
                </Button>
              </div>
              {t.summary && (
                <details>
                  <summary className="text-xs text-muted-foreground cursor-pointer">Mock interview summary</summary>
                  <Markdown>{t.summary}</Markdown>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
