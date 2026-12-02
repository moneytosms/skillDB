export type StageId = string;
export type Stage = { id: StageId; label: string; terminal?: boolean };

export type JobContact = { name: string; role?: string; email?: string; note?: string };

export type Job = {
  id: string;
  company: string;
  role: string;
  url?: string;
  location?: string;
  remote?: 'onsite' | 'hybrid' | 'remote';
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  source?: string;
  jd?: string;
  contacts?: JobContact[];
  stage: StageId;
  /** Order inside its column, ascending. */
  order: number;
  priority?: 1 | 2 | 3;
  tags: string[];
  /** Markdown. */
  notes: string;
  /** GeneratedResume.id of the resume tailored for this job. */
  resumeId?: string;
  /** CoverLetter.id linked to this job. */
  coverLetterId?: string;
  atsScore?: number;
  nextAction?: { text: string; due?: string };
  createdAt: string;
  updatedAt: string;
};

export type JobEvent = {
  id: string;
  jobId: string;
  at: string;
  /** 'stage' = a column move (from/to set). Other types are manual timeline entries. */
  type: 'stage' | 'note' | 'applied' | 'interview' | 'offer' | 'rejected';
  from?: StageId;
  to?: StageId;
  text?: string;
};

/** Props every board view takes. Views read from `jobs`; writes go through src/lib/jobs/jobs.ts and the live query refreshes. */
export type JobViewProps = { jobs: Job[]; onOpen: (jobId: string) => void };
