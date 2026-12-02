import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useStore, type AppPreferences } from '../../store/useStore';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { db } from '../../lib/db';
import { bookmarkletHref } from '../../lib/bookmarklet';
import { DEFAULT_REMINDER_DAYS, DEFAULT_STAGES } from '../../lib/jobs/stages';
import { moveJob } from '../../lib/jobs/jobs';
import type { Stage } from '../../lib/jobs/types';
import { SectionHeader, SettingRow } from './SectionHeader';

const MIN_STAGES = 2;
const MAX_REMINDER_DAYS = 90;
const secondaryButton = 'bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm disabled:opacity-50';
const iconButton = 'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-40 disabled:pointer-events-none';
const VIEWS: { value: NonNullable<AppPreferences['jobsView']>; label: string }[] = [
  { value: 'board', label: 'Board' },
  { value: 'table', label: 'Table' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'stats', label: 'Stats' },
];

/** The stages in use: the saved list, or the defaults. */
const currentStages = (): Stage[] => {
  const saved = useStore.getState().preferences.jobStages;
  return saved?.length ? saved : DEFAULT_STAGES;
};

const saveStages = (stages: Stage[] | undefined) => useStore.getState().updatePreferences({ jobStages: stages });

/** Stage id from a label: a lowercase slug, made unique against the ids in use. */
function newStageId(label: string, taken: string[]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'stage';
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

const jobCount = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`;

type StageRowProps = {
  stage: Stage;
  index: number;
  count: number;
  onRename: (label: string) => void;
  onTerminal: (terminal: boolean) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
};

function StageRow({ stage, index, count, onRename, onTerminal, onMove, onDelete }: StageRowProps) {
  const [label, setLabel] = useState(stage.label);
  useEffect(() => setLabel(stage.label), [stage.label]);

  const commit = () => {
    const next = label.trim();
    if (!next) setLabel(stage.label);
    else if (next !== stage.label) onRename(next);
  };

  return (
    <li className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0 border-b border-border last:border-0">
      <input
        aria-label={`Name of stage ${index + 1}`}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="flex-1 min-w-40 px-3 py-2 text-sm"
      />
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={!!stage.terminal} onChange={(e) => onTerminal(e.target.checked)} aria-label={`${stage.label} is a terminal stage`} />
        Terminal
      </label>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Move ${stage.label} up`} className={iconButton}>
          <ArrowUp size={16} />
        </button>
        <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`Move ${stage.label} down`} className={iconButton}>
          <ArrowDown size={16} />
        </button>
        <button type="button" onClick={onDelete} disabled={count <= MIN_STAGES} aria-label={`Delete ${stage.label}`} className={iconButton}>
          <Trash2 size={16} />
        </button>
      </div>
    </li>
  );
}

function ReminderDaysInput({ saved }: { saved: number }) {
  const [draft, setDraft] = useState(String(saved));
  useEffect(() => setDraft(String(saved)), [saved]);

  const change = (value: string) => {
    setDraft(value);
    const n = Number(value);
    if (value.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_REMINDER_DAYS) {
      useStore.getState().updatePreferences({ reminderDays: n });
    }
  };

  return (
    <input
      id="reminder-days"
      type="number"
      min={1}
      max={MAX_REMINDER_DAYS}
      step={1}
      value={draft}
      onChange={(e) => change(e.target.value)}
      onBlur={() => setDraft(String(saved))}
      className="w-full px-3 py-2 text-sm"
    />
  );
}

/** The bookmarklet link. React refuses javascript: URLs in props, so the href is set on the element. */
function BookmarkletLink({ href }: { href: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.setAttribute('href', href);
  }, [href]);
  return (
    <a
      ref={ref}
      draggable
      onClick={(e) => e.preventDefault()}
      className="inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90"
    >
      Save to skillDB
    </a>
  );
}

export default function JobTracker() {
  const jobStages = useStore((s) => s.preferences.jobStages);
  const reminderDays = useStore((s) => s.preferences.reminderDays) ?? DEFAULT_REMINDER_DAYS;
  const jobsView = useStore((s) => s.preferences.jobsView) ?? 'board';
  const stages = jobStages?.length ? jobStages : DEFAULT_STAGES;

  const bookmarklet = bookmarkletHref(window.location.origin);
  const [newLabel, setNewLabel] = useState('');
  const [deleting, setDeleting] = useState<{ stage: Stage; count: number; target: string } | null>(null);
  const [resetting, setResetting] = useState<{ count: number } | null>(null);

  const rename = (i: number, label: string) => saveStages(stages.map((s, j) => (j === i ? { ...s, label } : s)));
  const setTerminal = (i: number, terminal: boolean) => saveStages(stages.map((s, j) => (j === i ? { ...s, terminal } : s)));

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= stages.length) return;
    const next = [...stages];
    [next[i], next[j]] = [next[j], next[i]];
    saveStages(next);
  };

  const addStage = () => {
    const label = newLabel.trim();
    if (!label) return;
    saveStages([...stages, { id: newStageId(label, stages.map((s) => s.id)), label }]);
    setNewLabel('');
  };

  // A stage with jobs is never removed until its jobs have a new stage.
  const requestDelete = async (stage: Stage) => {
    const others = stages.filter((s) => s.id !== stage.id);
    const count = await db.jobs.where('stage').equals(stage.id).count();
    if (count === 0) saveStages(others);
    else setDeleting({ stage, count, target: others[0].id });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const { stage, target } = deleting;
    const jobs = await db.jobs.where('stage').equals(stage.id).sortBy('order');
    for (const job of jobs) await moveJob(job.id, target);
    saveStages(currentStages().filter((s) => s.id !== stage.id));
    const targetLabel = currentStages().find((s) => s.id === target)?.label ?? target;
    toast.success(`Moved ${jobCount(jobs.length)} to ${targetLabel}. Deleted ${stage.label}.`);
    setDeleting(null);
  };

  const requestReset = async () => {
    const known = DEFAULT_STAGES.map((s) => s.id);
    const count = await db.jobs.filter((j) => !known.includes(j.stage)).count();
    setResetting({ count });
  };

  // Jobs in stages that the defaults do not have move to the first default stage.
  const confirmReset = async () => {
    const known = DEFAULT_STAGES.map((s) => s.id);
    const orphans = await db.jobs.filter((j) => !known.includes(j.stage)).toArray();
    for (const job of orphans) await moveJob(job.id, DEFAULT_STAGES[0].id);
    saveStages(undefined);
    setResetting(null);
    toast.success('Job stages reset to defaults.');
  };

  const resetMessage = resetting && resetting.count > 0
    ? `${jobCount(resetting.count)} in custom stages move to ${DEFAULT_STAGES[0].label}. Stage names and terminal settings go back to the defaults.`
    : 'Stage names and terminal settings go back to the defaults.';

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarklet);
      toast.success('Bookmarklet copied');
    } catch {
      toast.error('Could not copy. Drag the button instead.');
    }
  };

  return (
    <>
      <SectionHeader title="Job tracker" description="The stages your applications move through, when a job counts as stale, and the view the Jobs page opens to. Changes save as you make them." />

      <div className="grid gap-8">
        <section aria-labelledby="job-stages-h">
          <h3 id="job-stages-h" className="font-medium mb-1">Stages</h3>
          <p className="text-sm text-muted-foreground mb-3">
            Columns on the board, in this order. Renaming keeps every job in its stage. Terminal stages are closed, so jobs there are never stale.
          </p>
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <ul aria-label="Job stages" className="flex flex-col">
              {stages.map((stage, i) => (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  index={i}
                  count={stages.length}
                  onRename={(label) => rename(i, label)}
                  onTerminal={(terminal) => setTerminal(i, terminal)}
                  onMove={(dir) => move(i, dir)}
                  onDelete={() => requestDelete(stage)}
                />
              ))}
            </ul>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addStage();
              }}
              className="flex flex-wrap gap-2 pt-5 mt-5 border-t border-border"
            >
              <input
                aria-label="New stage name"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="New stage name"
                className="flex-1 min-w-40 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={!newLabel.trim()} className={secondaryButton}>
                Add stage
              </button>
            </form>
          </div>
          <div className="flex justify-end mt-3">
            <button type="button" onClick={requestReset} disabled={!jobStages} className={secondaryButton}>
              Reset to defaults
            </button>
          </div>
        </section>

        <section aria-labelledby="job-view-h">
          <h3 id="job-view-h" className="font-medium mb-1">Reminders and view</h3>
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <SettingRow
              label="Stale after (days)"
              help={`A job with no activity for this many days is marked stale. Between 1 and ${MAX_REMINDER_DAYS}.`}
              htmlFor="reminder-days"
            >
              <ReminderDaysInput saved={reminderDays} />
            </SettingRow>
            <SettingRow label="Default view" help="The view the Jobs page opens to." htmlFor="jobs-view">
              <select
                id="jobs-view"
                value={jobsView}
                onChange={(e) => useStore.getState().updatePreferences({ jobsView: e.target.value as AppPreferences['jobsView'] })}
                className="w-full px-3 py-2 text-sm"
              >
                {VIEWS.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </SettingRow>
          </div>
        </section>

        <section aria-labelledby="bookmarklet-h">
          <h3 id="bookmarklet-h" className="font-medium mb-1">Save to skillDB bookmarklet</h3>
          <p className="text-sm text-muted-foreground mb-3">
            Drag to your bookmarks bar, then click it on any job posting after selecting the description. skillDB opens with the job form filled in.
          </p>
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-wrap items-center gap-3">
            <BookmarkletLink href={bookmarklet} />
            <button type="button" onClick={copyBookmarklet} className={secondaryButton}>
              Copy bookmarklet
            </button>
          </div>
        </section>
      </div>

      <Dialog open={deleting !== null} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent>
          {deleting && (
            <>
              <DialogHeader>
                <DialogTitle>Delete {deleting.stage.label}?</DialogTitle>
                <DialogDescription>
                  {jobCount(deleting.count)} {deleting.count === 1 ? 'is' : 'are'} in this stage. Choose where they go first.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-2 text-sm">
                <label htmlFor="move-target" className="font-medium">Move jobs to</label>
                <select
                  id="move-target"
                  value={deleting.target}
                  onChange={(e) => setDeleting((d) => (d ? { ...d, target: e.target.value } : d))}
                  className="w-full px-3 py-2 text-sm"
                >
                  {stages
                    .filter((s) => s.id !== deleting.stage.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                </select>
              </div>
              <DialogFooter>
                <button type="button" onClick={() => setDeleting(null)} className="px-4 py-2 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors">
                  Cancel
                </button>
                <button type="button" onClick={confirmDelete} className="px-4 py-2 rounded-md text-sm font-medium bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors">
                  Move jobs and delete stage
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={resetting !== null}
        title="Reset job stages?"
        message={resetMessage}
        confirmLabel="Reset stages"
        destructive
        onConfirm={confirmReset}
        onCancel={() => setResetting(null)}
      />
    </>
  );
}
