import type { Job } from './types';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const encoder = new TextEncoder();

/** Day key (local YYYY-MM-DD) of a job's due value, or null when it is not a valid date. */
export function dueDateKey(due: string): string | null {
  if (DATE_ONLY.test(due)) return due;
  const t = Date.parse(due);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const utcStamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const dateStamp = (ymd: string) => ymd.replace(/-/g, '');

/** RFC 5545 TEXT escaping. */
const escapeText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/** Fold a content line at 75 octets (UTF-8), continuation lines start with a space, never splitting a character. */
function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > 75) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n');
}

function eventLines(job: Job, stamp: string): string[] {
  const due = job.nextAction?.due;
  if (!due) return [];
  const dayKey = dueDateKey(due);
  if (!dayKey) return [];

  const lines = ['BEGIN:VEVENT', `UID:${job.id}@skilldb`, `DTSTAMP:${stamp}`];
  if (DATE_ONLY.test(due)) {
    const next = utcStamp(Date.parse(`${due}T00:00:00Z`) + DAY).slice(0, 8);
    lines.push(`DTSTART;VALUE=DATE:${dateStamp(due)}`, `DTEND;VALUE=DATE:${next}`);
  } else {
    const start = Date.parse(due);
    lines.push(`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(start + HOUR)}`);
  }
  lines.push(`SUMMARY:${escapeText(`${job.company} - ${job.nextAction!.text}`)}`);
  const desc = [`Role: ${job.role}`];
  if (job.url) desc.push(`URL: ${job.url}`);
  lines.push(`DESCRIPTION:${escapeText(desc.join('\n'))}`, 'END:VEVENT');
  return lines;
}

/** One VEVENT per job with a dated next action. Jobs without a due date are left out. */
export function jobsToIcs(jobs: Job[], now = new Date()): string {
  const stamp = utcStamp(now.getTime());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//skillDB//Jobs//EN', 'CALSCALE:GREGORIAN'];
  for (const job of jobs) lines.push(...eventLines(job, stamp));
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
