import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { extractJob } from "../../lib/jobs/extract";
import { createJob, updateJob } from "../../lib/jobs/jobs";
import type { Job } from "../../lib/jobs/types";

type Remote = NonNullable<Job["remote"]>;

const splitTags = (s: string) =>
  s
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

const num = (s: string) =>
  s.trim() === "" || Number.isNaN(Number(s)) ? undefined : Number(s);
const clean = (s: string) => s.trim() || undefined;

/** Add or edit a job. Pasted description fills empty fields only. Mounted by the parent while open. */
export function JobForm({
  job,
  initial,
  onClose,
}: {
  job?: Job;
  /** Starting values for a new job, such as fields from a bookmarklet. Ignored when editing. */
  initial?: Partial<Job>;
  onClose: () => void;
}) {
  const seed = job ?? initial;
  const [jd, setJd] = useState(seed?.jd ?? "");
  const [company, setCompany] = useState(seed?.company ?? "");
  const [role, setRole] = useState(seed?.role ?? "");
  const [url, setUrl] = useState(seed?.url ?? "");
  const [location, setLocation] = useState(seed?.location ?? "");
  const [remote, setRemote] = useState<Remote | "">(seed?.remote ?? "");
  const [salaryMin, setSalaryMin] = useState(seed?.salaryMin?.toString() ?? "");
  const [salaryMax, setSalaryMax] = useState(seed?.salaryMax?.toString() ?? "");
  const [currency, setCurrency] = useState(seed?.currency ?? "");
  const [source, setSource] = useState(seed?.source ?? "");
  const [priority, setPriority] = useState(seed?.priority?.toString() ?? "");
  const [tags, setTags] = useState(seed?.tags?.join(", ") ?? "");
  const [notes, setNotes] = useState(seed?.notes ?? "");
  const [error, setError] = useState("");
  const [extractMsg, setExtractMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const fillFromText = () => {
    const found = extractJob(jd);
    const filled: string[] = [];
    const pick = <T,>(
      current: string,
      value: T | undefined,
      set: (v: string) => void,
      label: string,
    ) => {
      if (current.trim() || value === undefined || value === "") return;
      set(String(value));
      filled.push(label);
    };
    pick(company, found.company, setCompany, "company");
    pick(role, found.role, setRole, "role");
    pick(location, found.location, setLocation, "location");
    pick(remote, found.remote, (v) => setRemote(v as Remote), "remote");
    pick(salaryMin, found.salaryMin, setSalaryMin, "salary min");
    pick(salaryMax, found.salaryMax, setSalaryMax, "salary max");
    pick(currency, found.currency, setCurrency, "currency");
    pick(url, found.url, setUrl, "url");
    setExtractMsg(
      filled.length
        ? `Filled ${filled.join(", ")}. Check each field.`
        : "Nothing new found. Fill the fields by hand.",
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) {
      setError("Company and role are required.");
      return;
    }
    setError("");
    setSaving(true);
    const fields = {
      company: company.trim(),
      role: role.trim(),
      url: clean(url),
      location: clean(location),
      remote: remote || undefined,
      salaryMin: num(salaryMin),
      salaryMax: num(salaryMax),
      currency: clean(currency),
      source: clean(source),
      priority: priority ? (Number(priority) as 1 | 2 | 3) : undefined,
      tags: splitTags(tags),
      notes,
      jd: jd.trim() || undefined,
    };
    try {
      if (job) await updateJob(job.id, fields);
      else await createJob(fields);
      toast.success(job ? "Job saved" : "Job added");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const field = "grid gap-1.5 text-sm";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{job ? "Edit job" : "Add job"}</DialogTitle>
          <DialogDescription>
            Paste a job description to fill what it states, then check the
            fields.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="grid gap-4">
          <label className={field}>
            <span>Job description</span>
            <textarea
              rows={5}
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              placeholder="Paste the posting text here"
              className="w-full px-3 py-2 text-sm"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fillFromText}
              disabled={!jd.trim()}
              className="px-3 py-1.5 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent disabled:opacity-50 disabled:pointer-events-none"
            >
              Fill from description
            </button>
            {extractMsg && (
              <p className="text-xs text-muted-foreground">{extractMsg}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={field}>
              <span>Company *</span>
              <input
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Role *</span>
              <input
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Link</span>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Location</span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Remote</span>
              <select
                value={remote}
                onChange={(e) => setRemote(e.target.value as Remote | "")}
                className="w-full px-3 py-2 text-sm"
              >
                <option value="">Not stated</option>
                <option value="onsite">On-site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>
            </label>
            <label className={field}>
              <span>Currency</span>
              <input
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="USD"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Salary min</span>
              <input
                inputMode="numeric"
                value={salaryMin}
                onChange={(e) => setSalaryMin(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Salary max</span>
              <input
                inputMode="numeric"
                value={salaryMax}
                onChange={(e) => setSalaryMax(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Source</span>
              <input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Where you found it"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className={field}>
              <span>Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                <option value="1">1 (highest)</option>
                <option value="2">2</option>
                <option value="3">3 (lowest)</option>
              </select>
            </label>
            <label className={`${field} sm:col-span-2`}>
              <span>Tags</span>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Comma separated, e.g. backend, Go"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className={field}>
            <span>Notes</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm"
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {job ? "Save job" : "Add job"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
