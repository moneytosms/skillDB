import { isJsonResume } from './jsonResume';

// Rules-first classifier for the omnibox: decides what a pasted or dropped text is.
export type Classified =
  | { kind: 'github-repo'; owner: string; repo: string; url: string }
  | { kind: 'job-url'; url: string }
  | { kind: 'url'; url: string }
  | { kind: 'resume-file'; json: unknown } // skillDB export or JSON Resume
  | { kind: 'resume'; text: string }
  | { kind: 'job-description'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'unknown'; text: string };

const JOB_BOARDS = /(^|\.)(linkedin\.com\/jobs|greenhouse\.io|lever\.co|myworkdayjobs\.com|workday\.com|indeed\.[a-z.]+|wellfound\.com|angel\.co|ashbyhq\.com|smartrecruiters\.com|glassdoor\.[a-z.]+|naukri\.com|jobs\.)/i;
const JD_CUES = /\b(responsibilities|requirements|qualifications|what you('|’)ll do|about the role|we('|’)re looking for|we are looking for|nice to have|preferred|benefits|apply now|years of experience|job description)\b/gi;
const RESUME_SECTIONS = /^\s*(experience|work experience|education|skills|projects|certifications|summary)\s*:?\s*$/gim;
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{7,}\d/;

function asUrl(s: string): URL | null {
  if (/\s/.test(s)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.hostname.includes('.') ? u : null;
  } catch {
    return null;
  }
}

export function classifyInput(raw: string): Classified {
  const text = raw.trim();

  const url = asUrl(text);
  if (url) {
    const gh = url.hostname.replace(/^www\./, '') === 'github.com' && url.pathname.split('/').filter(Boolean);
    if (gh && gh.length >= 2) return { kind: 'github-repo', owner: gh[0], repo: gh[1].replace(/\.git$/, ''), url: `https://github.com/${gh[0]}/${gh[1]}` };
    if (JOB_BOARDS.test(url.hostname + url.pathname)) return { kind: 'job-url', url: url.href };
    return { kind: 'url', url: url.href };
  }

  if (text.startsWith('{')) {
    try {
      const json = JSON.parse(text);
      if (json?.format === 'skilldb' || json?.profile || isJsonResume(json)) return { kind: 'resume-file', json };
    } catch {
      // not JSON: fall through to text rules
    }
  }

  const sections = text.match(RESUME_SECTIONS)?.length ?? 0;
  const jdCues = new Set((text.match(JD_CUES) ?? []).map((c) => c.toLowerCase())).size;
  if (sections >= 2 && CONTACT.test(text) && jdCues < 2) return { kind: 'resume', text };
  if (jdCues >= 2 || (jdCues >= 1 && text.length > 400)) return { kind: 'job-description', text };

  const words = text.split(/\s+/).filter(Boolean).length;
  if (!text.includes('\n') && words >= 4 && words <= 40 && !text.endsWith('?')) return { kind: 'bullet', text: text.replace(/^[-*•]\s*/, '') };

  return { kind: 'unknown', text };
}
