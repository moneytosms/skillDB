import { describe, expect, it } from 'vitest';
import { applyLinks } from './pdf';
import { detectColumns, itemsToLines, textToLines, type RawItem } from './lines';
import { headingKey, splitSections } from './sections';
import { DATE_RANGE, EMAIL, PHONE, findRange, toDate } from './extract';
import { computeFlags } from './flags';
import { parseResumeFile, parseText } from './index';
import { emptyProfile } from '../profile';

const item = (str: string, x: number, y: number, extra: Partial<RawItem> = {}): RawItem => ({
  str, page: 1, x, y, width: str.length * 5, height: 10, bold: false, hasEOL: false, ...extra,
});

describe('itemsToLines', () => {
  it('groups items on the same baseline, sorts by x and adds spaces at gaps', () => {
    const lines = itemsToLines([item('World', 60, 100.5), item('Hello', 10, 100), item('Next', 10, 120)]);
    expect(lines.map((l) => l.text)).toEqual(['Hello World', 'Next']);
  });

  it('joins touching items without a space', () => {
    expect(itemsToLines([item('Java', 10, 50), item('Script', 30, 50)])[0].text).toBe('JavaScript');
  });

  it('starts a new line after hasEOL even on the same y', () => {
    const lines = itemsToLines([item('One', 10, 50, { hasEOL: true }), item('Two', 200, 50)]);
    expect(lines.map((l) => l.text)).toEqual(['One', 'Two']);
  });

  it('marks a line bold only when every visible item is bold', () => {
    const [a, b] = itemsToLines([item('Head', 10, 10, { bold: true }), item('Mixed', 10, 30, { bold: true }), item('plain', 60, 30)]);
    expect(a.bold).toBe(true);
    expect(b.bold).toBe(false);
  });
});

describe('detectColumns', () => {
  const line = (x: number, y: number) => ({ text: 'some text', page: 1, x, y, height: 10, bold: false });
  it('reports 2 when many lines start right of 40% of the page', () => {
    const lines = [...Array.from({ length: 8 }, (_, i) => line(40, i * 20)), ...Array.from({ length: 6 }, (_, i) => line(400, i * 20))];
    expect(detectColumns(lines, [612])).toBe(2);
  });
  it('reports 1 for a single column with a right-aligned date or two', () => {
    const lines = [...Array.from({ length: 12 }, (_, i) => line(40, i * 20)), line(500, 0), line(500, 40)];
    expect(detectColumns(lines, [612])).toBe(1);
  });
});

describe('headings', () => {
  it('maps dictionary headings to sections', () => {
    expect(headingKey('Professional Experience')).toBe('experience');
    expect(headingKey('WORK HISTORY')).toBe('experience');
    expect(headingKey('Technical Skills')).toBe('skills');
    expect(headingKey('Education')).toBe('education');
    expect(headingKey('Summary')).toBe('profile');
    expect(headingKey('Awards & Certifications')).toBe('misc');
    expect(headingKey('Publications')).toBe('misc');
    expect(headingKey('Volunteer')).toBe('misc');
  });
  it('rejects sentences and long lines', () => {
    expect(headingKey('Built experience tooling for teams')).toBeNull();
    expect(headingKey('Senior Software Engineer')).toBeNull();
  });
  it('needs heading style when style is known', () => {
    const lines = itemsToLines([item('Jane Doe', 10, 10, { height: 20 }), item('Experience', 10, 40), item('EDUCATION', 10, 60)]);
    const { headings, blocks } = splitSections(lines);
    expect(headings).toEqual(['EDUCATION']);
    expect(blocks[0].key).toBe('profile');
  });
  it('flags bold short lines that are not standard headings', () => {
    const lines = itemsToLines([
      item('Jane Doe', 10, 10, { height: 20 }),
      item('Where I Worked', 10, 40, { bold: true }),
      item('Did things.', 10, 60),
      item('My Toolbox', 10, 80, { bold: true }),
    ]);
    expect(splitSections(lines).nonstandard).toBe(true);
  });
});

describe('dates', () => {
  it.each([
    ['Mar 2021 - Present', '2021-03', 'Present'],
    ['03/2019 – 06/2021', '2019-03', '2021-06'],
    ['2018-07 – 2021-02', '2018-07', '2021-02'],
    ['2014 to 2018', '2014', '2018'],
    ['September 2020 — Current', '2020-09', 'Present'],
  ])('reads %s', (text, start, end) => {
    expect(DATE_RANGE.test(text)).toBe(true);
    expect(findRange(`Engineer, Acme ${text}`)).toMatchObject({ start, end, rest: 'Engineer, Acme' });
  });
  it('ignores phone numbers and lone years', () => {
    expect(DATE_RANGE.test('+1 415 555 0134')).toBe(false);
    expect(DATE_RANGE.test('Graduated 2018')).toBe(false);
  });
  it('normalises single dates', () => {
    expect(toDate('Jan 2020')).toBe('2020-01');
    expect(toDate('7/2019')).toBe('2019-07');
    expect(toDate('now')).toBe('Present');
  });
});

describe('contact patterns', () => {
  it('finds emails', () => {
    expect(EMAIL.exec('Mail: jane.doe+cv@mail.example.co.uk | Phone')?.[0]).toBe('jane.doe+cv@mail.example.co.uk');
  });
  it('finds phone numbers in common formats', () => {
    for (const p of ['+1 415 555 0134', '(312) 555-0187', '+44 20 7946 0958', '415.555.0134']) {
      expect([...`call ${p} today`.matchAll(PHONE)].map((m) => m[0].trim())).toContain(p);
    }
  });
});

describe('parseText', () => {
  const text = `Jane Doe
jane@example.com | +1 555 010 0199 | linkedin.com/in/janedoe | github.com/janedoe
EXPERIENCE
Backend Engineer at Initech
Jan 2020 - Present
• Built the billing API serving 2M users.
• Reduced costs by 30% through caching and
query tuning.
EDUCATION
State University, B.S. Computer Science, 2015 - 2019, GPA: 3.7
SKILLS
Languages: Go, Python, SQL
Docker, Kubernetes
CERTIFICATIONS
AWS Solutions Architect - Amazon, 2021`;

  it('extracts every section', () => {
    const r = parseText(text);
    const p = r.profile;
    expect(r.source).toBe('text');
    expect(r.headings).toEqual(['EXPERIENCE', 'EDUCATION', 'SKILLS', 'CERTIFICATIONS']);
    expect(p.personalInfo).toMatchObject({ name: 'Jane Doe', email: 'jane@example.com', phone: '+1 555 010 0199' });
    expect(p.personalInfo.linkedin).toContain('linkedin.com/in/janedoe');
    expect(p.personalInfo.github).toContain('github.com/janedoe');
    expect(p.experience[0]).toMatchObject({ role: 'Backend Engineer', company: 'Initech', startDate: '2020-01' });
    expect(p.experience[0].bullets.map((b) => b.text)).toEqual(['Built the billing API serving 2M users.', 'Reduced costs by 30% through caching and query tuning.']);
    expect(p.education[0]).toMatchObject({ institution: 'State University', degree: 'B.S. Computer Science', cgpa: '3.7' });
    expect(p.skills).toEqual([
      expect.objectContaining({ category: 'Languages', items: ['Go', 'Python', 'SQL'] }),
      expect.objectContaining({ category: 'Skills', items: ['Docker', 'Kubernetes'] }),
    ]);
    expect(p.miscellaneous[0]).toMatchObject({ type: 'Certification', title: 'AWS Solutions Architect' });
    expect(r.confidence.experience).toBeGreaterThan(0.8);
    expect(r.confidence.projects).toBe(0);
    expect(r.flags).toEqual([]);
  });

  it('flags missing contact details and absent text', () => {
    const ids = parseText('Just a few words').flags.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(['no-text', 'missing-email', 'missing-phone']));
  });
});

describe('computeFlags', () => {
  const meta = { pages: 2, fonts: [], chars: 900, columns: 1, lowTextPages: [] as number[] };
  const profile = { ...emptyProfile(), personalInfo: { ...emptyProfile().personalInfo, name: 'A', email: 'a@b.co', phone: '1' } };
  it('flags text-in-images only when some pages do have text', () => {
    expect(computeFlags({ profile, meta: { ...meta, lowTextPages: [2] }, nonstandard: false, hasDates: true }).map((f) => f.id)).toEqual(['text-in-images']);
    expect(computeFlags({ profile, meta: { ...meta, lowTextPages: [1, 2] }, nonstandard: false, hasDates: true }).map((f) => f.id)).toEqual([]);
  });
  it('flags multi-column and nonstandard headings', () => {
    expect(computeFlags({ profile, meta: { ...meta, columns: 2 }, nonstandard: true, hasDates: true }).map((f) => f.id)).toEqual(['multi-column', 'nonstandard-headings']);
  });
});

describe('applyLinks', () => {
  const links = [{ rect: [100, 700, 160, 712], url: 'https://linkedin.com/in/jane' }];
  it('replaces text inside a link rect with the URL and dedupes split runs', () => {
    const out = applyLinks(
      [
        { str: 'Linked', x: 100, y: 702, height: 10 },
        { str: 'In', x: 130, y: 702, height: 10 },
        { str: 'Elsewhere', x: 300, y: 702, height: 10 },
      ],
      links,
    );
    expect(out.map((i) => i.str)).toEqual(['https://linkedin.com/in/jane', '', 'Elsewhere']);
  });
  it('allows 5pt of horizontal slack and leaves lines above alone', () => {
    const out = applyLinks(
      [
        { str: 'x', x: 96, y: 702, height: 10 },
        { str: 'above', x: 100, y: 730, height: 10 },
      ],
      links,
    );
    expect(out.map((i) => i.str)).toEqual(['https://linkedin.com/in/jane', 'above']);
  });
});

describe('parseResumeFile', () => {
  it('routes text files to the text parser', async () => {
    const r = await parseResumeFile(new File(['Jane Doe\njane@example.com'], 'cv.txt', { type: 'text/plain' }));
    expect(r.profile.personalInfo.email).toBe('jane@example.com');
  });
  it('rejects unsupported file types', async () => {
    await expect(parseResumeFile(new File([new Uint8Array(4)], 'cv.xyz', { type: 'application/octet-stream' }))).rejects.toThrow('Unsupported file type');
  });
});

it('textToLines drops blank lines', () => {
  expect(textToLines('a\n\n  b  \r\nc').map((l) => l.text)).toEqual(['a', 'b', 'c']);
});
