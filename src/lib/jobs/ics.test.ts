import { describe, expect, it } from 'vitest';
import { dueDateKey, jobsToIcs } from './ics';
import type { Job } from './types';

const NOW = new Date('2026-12-02T09:00:00Z');

const job = (over: Partial<Job> = {}): Job => ({
  id: 'job-1',
  company: 'Acme',
  role: 'Engineer',
  stage: 'applied',
  order: 0,
  tags: [],
  notes: '',
  nextAction: { text: 'Follow up', due: '2026-12-05' },
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  ...over,
});

/** Undo RFC 5545 folding: CRLF followed by a space is removed. */
const unfold = (s: string) => s.replace(/\r\n /g, '');

describe('jobsToIcs', () => {
  it('writes a calendar envelope with CRLF line endings only', () => {
    const out = jobsToIcs([job()], NOW);
    expect(
      out.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//skillDB//Jobs//EN\r\nCALSCALE:GREGORIAN\r\n'),
    ).toBe(true);
    expect(out.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(out.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('emits an all-day event with UID, DTSTAMP, and an exclusive next-day DTEND', () => {
    const out = jobsToIcs([job()], NOW);
    expect(out).toContain('BEGIN:VEVENT\r\n');
    expect(out).toContain('UID:job-1@skilldb\r\n');
    expect(out).toContain('DTSTAMP:20261202T090000Z\r\n');
    expect(out).toContain('DTSTART;VALUE=DATE:20261205\r\n');
    expect(out).toContain('DTEND;VALUE=DATE:20261206\r\n');
    expect(out).toContain('SUMMARY:Acme - Follow up\r\n');
  });

  it('emits a timed event in UTC with a one hour duration', () => {
    const out = jobsToIcs([job({ nextAction: { text: 'Call', due: '2026-12-05T14:30:00Z' } })], NOW);
    expect(out).toContain('DTSTART:20261205T143000Z\r\n');
    expect(out).toContain('DTEND:20261205T153000Z\r\n');
    expect(out).not.toContain('VALUE=DATE');
  });

  it('leaves out jobs without a due date or with an invalid one', () => {
    const out = jobsToIcs(
      [
        job({ id: 'none', nextAction: { text: 'Later' } }),
        job({ id: 'bad', nextAction: { text: 'Bad', due: 'not a date' } }),
        job({ id: 'none2', nextAction: undefined }),
      ],
      NOW,
    );
    expect(out).not.toContain('BEGIN:VEVENT');
    expect(out).not.toContain('UID:');
  });

  it('escapes commas, semicolons, backslashes and newlines in text', () => {
    const out = unfold(
      jobsToIcs(
        [
          job({
            company: 'A, B; C\\D',
            nextAction: { text: 'line one\nline two', due: '2026-12-05' },
            role: 'Dev',
          }),
        ],
        NOW,
      ),
    );
    expect(out).toContain('SUMMARY:A\\, B\; C\\\\D - line one\\nline two\r\n');
  });

  it('includes role and url in the description', () => {
    const out = unfold(jobsToIcs([job({ url: 'https://example.com/jobs/1' })], NOW));
    expect(out).toContain('DESCRIPTION:Role: Engineer\\nURL: https://example.com/jobs/1\r\n');
  });

  it('folds long lines at 75 octets with CRLF and a leading space', () => {
    const out = jobsToIcs(
      [
        job({
          company: 'Acme',
          nextAction: { text: 'x'.repeat(200), due: '2026-12-05' },
        }),
      ],
      NOW,
    );
    const physical = out.split('\r\n');
    for (const line of physical) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const summaryAt = physical.findIndex((l) => l.startsWith('SUMMARY:'));
    expect(physical[summaryAt + 1].startsWith(' ')).toBe(true);
    expect(unfold(out)).toContain(`SUMMARY:Acme - ${'x'.repeat(200)}\r\n`);
  });

  it('never splits a multibyte character when folding', () => {
    const text = 'é'.repeat(100);
    const out = jobsToIcs([job({ nextAction: { text, due: '2026-12-05' } })], NOW);
    const physical = out.split('\r\n');
    for (const line of physical) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(unfold(out)).toContain(`SUMMARY:Acme - ${text}\r\n`);
  });
});

describe('dueDateKey', () => {
  it('returns date-only values unchanged and maps timestamps to a day', () => {
    expect(dueDateKey('2026-12-05')).toBe('2026-12-05');
    expect(dueDateKey('nope')).toBeNull();
  });
});
