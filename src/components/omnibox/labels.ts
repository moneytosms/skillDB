import type { Classified } from '../../lib/classify';

export const DETECTED_LABEL: Record<Classified['kind'], string> = {
  'job-description': 'job description',
  'resume-file': 'skillDB or JSON Resume file',
  resume: 'resume text',
  'github-repo': 'GitHub repository',
  'job-url': 'job posting link',
  url: 'link',
  bullet: 'resume bullet',
  unknown: 'nothing yet',
};
