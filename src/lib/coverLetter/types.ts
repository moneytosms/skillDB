export type CoverLetter = {
  id: string;
  jobId?: string;
  title: string;
  /** Plain text with {{field}} merge tokens; blank lines separate paragraphs. */
  body: string;
  createdAt: string;
  updatedAt: string;
};
