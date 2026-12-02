import { describe, expect, it } from 'vitest';
import { extractJob } from './extract';

const HYBRID_SF = `Senior Backend Engineer
Acme Corp · San Francisco, CA · Hybrid
Salary: $150,000 - $190,000 per year

About Acme Corp
We build payments infrastructure for small merchants.
Apply at https://boards.greenhouse.io/acme/jobs/12345.`;

const LABELLED_BERLIN = `Job Title: Product Designer
Company: Lumen Labs
Location: Berlin, Germany (Hybrid)
Compensation: €65k-80k
Apply: https://jobs.lever.co/lumenlabs/abc-123`;

const REMOTE_US = `Data Analyst (Remote)
Northwind Analytics is hiring a Data Analyst to join our growing team.
We're a fully remote team across the US.
Pay range: USD 90k to 110k depending on experience.`;

const ONSITE_LONDON = `Software Engineer - Platform
Brightwave Ltd | London, UK | On-site
Salary: £50,000 - £60,000 per annum`;

const NOTHING = `We love cats and long walks on the beach.
Please send us a poem.`;

const NOT_REMOTE = `Position: Staff Engineer
Hooli
About Hooli
Hooli is hiring a Staff Engineer for our Palo Alto office. This role is onsite, not remote.
Base salary range: $200,000-$260,000 USD.
Learn more: https://hooli.example/careers/staff-engineer).`;

describe('extractJob', () => {
  it('reads company, role, location, remote, salary and url from a hybrid US posting', () => {
    expect(extractJob(HYBRID_SF)).toEqual({
      company: 'Acme Corp',
      role: 'Senior Backend Engineer',
      location: 'San Francisco, CA',
      remote: 'hybrid',
      salaryMin: 150000,
      salaryMax: 190000,
      currency: 'USD',
      url: 'https://boards.greenhouse.io/acme/jobs/12345',
    });
  });

  it('prefers labelled fields and converts k-suffixed euro salaries', () => {
    expect(extractJob(LABELLED_BERLIN)).toEqual({
      company: 'Lumen Labs',
      role: 'Product Designer',
      location: 'Berlin, Germany',
      remote: 'hybrid',
      salaryMin: 65000,
      salaryMax: 80000,
      currency: 'EUR',
      url: 'https://jobs.lever.co/lumenlabs/abc-123',
    });
  });

  it('takes the company from "X is hiring" and treats "fully remote" as remote', () => {
    expect(extractJob(REMOTE_US)).toEqual({
      company: 'Northwind Analytics',
      role: 'Data Analyst',
      remote: 'remote',
      salaryMin: 90000,
      salaryMax: 110000,
      currency: 'USD',
    });
  });

  it('splits the title at a dash and reads an onsite city segment and GBP range', () => {
    expect(extractJob(ONSITE_LONDON)).toEqual({
      role: 'Software Engineer',
      location: 'London, UK',
      remote: 'onsite',
      salaryMin: 50000,
      salaryMax: 60000,
      currency: 'GBP',
    });
  });

  it('does not read "not remote" as remote and takes a single USD range', () => {
    expect(extractJob(NOT_REMOTE)).toEqual({
      company: 'Hooli',
      role: 'Staff Engineer',
      remote: 'onsite',
      salaryMin: 200000,
      salaryMax: 260000,
      currency: 'USD',
      url: 'https://hooli.example/careers/staff-engineer',
    });
  });

  it('returns an empty object when nothing can be extracted', () => {
    expect(extractJob(NOTHING)).toEqual({});
  });

  it('ignores small numbers and plain years as salary', () => {
    expect(extractJob('Senior Engineer\n5 to 10 years of experience. Founded 2019-2024.')).toEqual({ role: 'Senior Engineer' });
  });
});
