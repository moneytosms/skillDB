import { useEffect, useState } from 'react';
import { Download, Pencil, Plus } from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import type { CoverLetter } from '../../lib/coverLetter/types';
import { createCoverLetter, getCoverLetter, linkCoverLetter } from '../../lib/coverLetter/store';
import { DEFAULT_BODY } from '../../lib/coverLetter/merge';
import { CoverLetterEditor, downloadCoverLetter } from './CoverLetterEditor';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';

/** Cover letter linked to this job (Job.coverLetterId): create, edit, and download. Implemented by unit e3. */
export function JobCoverLetter({ job }: { job: Job }) {
  const profile = useStore((s) => s.profile);
  const [letter, setLetter] = useState<CoverLetter | undefined>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const id = job.coverLetterId;
    if (!id) {
      setLetter(undefined);
      return;
    }
    void getCoverLetter(id).then((found) => {
      if (!cancelled) setLetter(found);
    });
    return () => {
      cancelled = true;
    };
  }, [job.coverLetterId]);

  const create = async () => {
    setError(null);
    try {
      const created = await createCoverLetter({
        title: `Cover letter - ${job.company}`,
        body: DEFAULT_BODY,
        jobId: job.id,
      });
      await linkCoverLetter(job.id, created.id);
      setLetter(created);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not create the cover letter.');
    }
  };

  const download = async () => {
    if (!letter) return;
    setError(null);
    try {
      await downloadCoverLetter(letter.body, job, profile);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'PDF compile failed');
    }
  };

  if (!letter) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Cover letter</h3>
        <p className="text-sm text-muted-foreground">No cover letter for this job yet.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void create()} className="self-start">
          <Plus className="w-4 h-4" aria-hidden="true" /> Create cover letter
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Cover letter</h3>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3">
        <span className="text-sm">{letter.title}</span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="w-4 h-4" aria-hidden="true" /> Edit
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void download()}>
            <Download className="w-4 h-4" aria-hidden="true" /> Download PDF
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{letter.title}</DialogTitle>
          </DialogHeader>
          <CoverLetterEditor letter={letter} job={job} profile={profile} />
        </DialogContent>
      </Dialog>
    </section>
  );
}
