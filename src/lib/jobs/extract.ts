import type { Job } from './types';

/** Rule-based company/role/location/salary from a pasted job description. Implemented by unit e1. */
export function extractJob(_text: string): Partial<Pick<Job, 'company' | 'role' | 'location' | 'remote' | 'salaryMin' | 'salaryMax' | 'currency' | 'url'>> {
  return {};
}
