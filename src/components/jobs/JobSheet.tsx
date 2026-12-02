import { useEffect, useMemo, useState } from "react";
import { liveQuery } from "dexie";
import { Pencil, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { ConfirmDialog } from "../ConfirmDialog";
import { Markdown } from "../chat/Markdown";
import { useStore } from "../../store/useStore";
import { getStages } from "../../lib/jobs/stages";
import {
  addEvent,
  deleteJob,
  listEvents,
  moveJob,
  updateJob,
} from "../../lib/jobs/jobs";
import { useJobs } from "../../lib/jobs/useJobs";
import type { Job, JobContact, JobEvent } from "../../lib/jobs/types";
import { JdAnalysis } from "./JdAnalysis";
import { JdHighlight } from "./JdHighlight";
import { JobCoverLetter } from "./JobCoverLetter";
import { JobForm } from "./JobForm";
import { JobPrep } from "./JobPrep";
import { JobResumeLink } from "./JobResumeLink";

const TYPE_LABEL: Record<
  Exclude<JobEvent["type"], "stage" | "note">,
  string
> = {
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

/** Readable timeline line. Stage events name the columns, manual entries show their text. */
export function eventText(
  e: JobEvent,
  stageLabel: (id: string) => string,
): string {
  if (e.type === "stage")
    return e.from
      ? `Moved ${stageLabel(e.from)} to ${stageLabel(e.to ?? "")}`
      : `Added to ${stageLabel(e.to ?? "")}`;
  if (e.type === "note") return e.text ?? "";
  return e.text ? `${TYPE_LABEL[e.type]}: ${e.text}` : TYPE_LABEL[e.type];
}

/** Card detail sheet for one job. Opens when jobId is set; mounts the JD, resume and prep sections. */
export function JobSheet({
  jobId,
  onClose,
}: {
  jobId: string | null;
  onClose: () => void;
}) {
  const jobs = useJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
  if (!job) return null;
  return <JobDialog key={job.id} job={job} onClose={onClose} />;
}

function JobDialog({ job, onClose }: { job: Job; onClose: () => void }) {
  const customStages = useStore((s) => s.preferences.jobStages);
  const stages = useMemo(() => getStages(), [customStages]);
  const stageLabel = (id: string) =>
    stages.find((s) => s.id === id)?.label ?? id;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [events, setEvents] = useState<JobEvent[]>([]);

  useEffect(() => {
    const sub = liveQuery(() => listEvents(job.id)).subscribe({
      next: setEvents,
      error: () => {},
    });
    return () => sub.unsubscribe();
  }, [job.id]);

  const remove = async () => {
    await deleteJob(job.id);
    onClose();
  };

  return (
    <>
      <Dialog open={!confirmDelete} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{job.company}</DialogTitle>
            <DialogDescription>{job.role}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 text-sm">
              <span>Stage</span>
              <select
                value={job.stage}
                onChange={(e) => void moveJob(job.id, e.target.value)}
                className="px-3 py-2 text-sm"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent"
            >
              <Pencil className="w-4 h-4" /> Edit
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm border border-border text-destructive hover:bg-accent"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          </div>
          {job.url && (
            <a
              href={job.url}
              target="_blank"
              rel="noreferrer"
              className="text-sm underline underline-offset-4 break-all"
            >
              {job.url}
            </a>
          )}

          {job.jd && <JdHighlight job={job} />}
          {job.jd && <JdAnalysis jd={job.jd} />}
          <JobResumeLink job={job} />
          <JobCoverLetter job={job} />
          <JobPrep job={job} />

          <NotesSection job={job} />
          <ContactsSection job={job} />
          <NextActionSection job={job} />
          <TimelineSection job={job} events={events} stageLabel={stageLabel} />
        </DialogContent>
      </Dialog>

      {editing && <JobForm job={job} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this job?"
        message={`${job.company} · ${job.role} and its timeline will be removed.`}
        confirmLabel="Delete job"
        destructive
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

const sectionClass = "grid gap-3 border-t border-border pt-4";
const headingClass = "text-sm font-semibold";
const smallButton =
  "px-3 py-1.5 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent disabled:opacity-50 disabled:pointer-events-none";

function NotesSection({ job }: { job: Job }) {
  const [draft, setDraft] = useState<string | null>(null);

  const blur = () => {
    if (draft !== null && draft !== job.notes)
      void updateJob(job.id, { notes: draft });
    setDraft(null);
  };

  return (
    <section className={sectionClass} aria-labelledby="job-notes">
      <div className="flex items-center justify-between">
        <h3 id="job-notes" className={headingClass}>
          Notes
        </h3>
        {draft === null && (
          <button
            type="button"
            onClick={() => setDraft(job.notes)}
            className={smallButton}
          >
            Edit notes
          </button>
        )}
      </div>
      {draft === null ? (
        job.notes.trim() ? (
          <Markdown>{job.notes}</Markdown>
        ) : (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        )
      ) : (
        <textarea
          autoFocus
          rows={6}
          aria-label="Notes"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={blur}
          placeholder="Markdown is fine. Changes save when you leave the box."
          className="w-full px-3 py-2 text-sm"
        />
      )}
    </section>
  );
}

function ContactsSection({ job }: { job: Job }) {
  const contacts = job.contacts ?? [];
  const [form, setForm] = useState({ name: "", role: "", email: "", note: "" });

  const save = (next: JobContact[]) =>
    void updateJob(job.id, { contacts: next });

  const add = () => {
    if (!form.name.trim()) return;
    const contact: JobContact = {
      name: form.name.trim(),
      role: form.role.trim() || undefined,
      email: form.email.trim() || undefined,
      note: form.note.trim() || undefined,
    };
    save([...contacts, contact]);
    setForm({ name: "", role: "", email: "", note: "" });
  };

  return (
    <section className={sectionClass} aria-labelledby="job-contacts">
      <h3 id="job-contacts" className={headingClass}>
        Contacts
      </h3>
      {contacts.length === 0 && (
        <p className="text-sm text-muted-foreground">No contacts yet.</p>
      )}
      <ul className="grid gap-2">
        {contacts.map((c, i) => (
          <li
            key={i}
            className="flex items-start justify-between gap-3 p-3 rounded-lg bg-secondary border border-border"
          >
            <div className="text-sm min-w-0">
              <p className="font-medium">
                {c.name}
                {c.role && (
                  <span className="text-muted-foreground"> · {c.role}</span>
                )}
              </p>
              {c.email && (
                <p className="text-muted-foreground break-all">{c.email}</p>
              )}
              {c.note && <p className="text-muted-foreground">{c.note}</p>}
            </div>
            <button
              type="button"
              aria-label={`Remove contact ${c.name}`}
              onClick={() => save(contacts.filter((_, j) => j !== i))}
              className="p-1 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          aria-label="Contact name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Name"
          className="w-full px-3 py-2 text-sm"
        />
        <input
          aria-label="Contact role"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          placeholder="Role, e.g. Recruiter"
          className="w-full px-3 py-2 text-sm"
        />
        <input
          aria-label="Contact email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="Email"
          className="w-full px-3 py-2 text-sm"
        />
        <input
          aria-label="Contact note"
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
          placeholder="Note"
          className="w-full px-3 py-2 text-sm"
        />
      </div>
      <div>
        <button
          type="button"
          onClick={add}
          disabled={!form.name.trim()}
          className={smallButton}
        >
          Add contact
        </button>
      </div>
    </section>
  );
}

function NextActionSection({ job }: { job: Job }) {
  const [text, setText] = useState(job.nextAction?.text ?? "");
  const [due, setDue] = useState(job.nextAction?.due ?? "");

  const save = () => {
    const t = text.trim();
    void updateJob(job.id, {
      nextAction: t ? { text: t, due: due || undefined } : undefined,
    });
  };

  const clear = () => {
    setText("");
    setDue("");
    void updateJob(job.id, { nextAction: undefined });
  };

  return (
    <section className={sectionClass} aria-labelledby="job-next">
      <h3 id="job-next" className={headingClass}>
        Next action
      </h3>
      <div className="grid gap-2 sm:grid-cols-[1fr_11rem]">
        <input
          aria-label="Next action"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Send thank-you note"
          className="w-full px-3 py-2 text-sm"
        />
        <input
          aria-label="Next action due date"
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="w-full px-3 py-2 text-sm"
        />
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={save} className={smallButton}>
          Save next action
        </button>
        {job.nextAction && (
          <button type="button" onClick={clear} className={smallButton}>
            Clear
          </button>
        )}
      </div>
    </section>
  );
}

function TimelineSection({
  job,
  events,
  stageLabel,
}: {
  job: Job;
  events: JobEvent[];
  stageLabel: (id: string) => string;
}) {
  const [note, setNote] = useState("");

  const add = async () => {
    const text = note.trim();
    if (!text) return;
    setNote("");
    await addEvent(job.id, { type: "note", text });
  };

  return (
    <section className={sectionClass} aria-labelledby="job-timeline">
      <h3 id="job-timeline" className={headingClass}>
        Timeline
      </h3>
      <div className="flex gap-2">
        <input
          aria-label="Add note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void add();
          }}
          placeholder="Add a note to the timeline"
          className="w-full px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={add}
          disabled={!note.trim()}
          className={smallButton}
        >
          Add note
        </button>
      </div>
      <ol className="grid gap-2">
        {[...events].reverse().map((e) => (
          <li key={e.id} className="flex flex-col text-sm">
            <span className="text-xs text-muted-foreground">
              {new Date(e.at).toLocaleString()}
            </span>
            <span>{eventText(e, stageLabel)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
