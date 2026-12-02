import { describe, expect, it } from 'vitest';
import { JD_MAX, bookmarkletHref, readPrefill } from './bookmarklet';

describe('bookmarkletHref', () => {
  it('is a javascript: URL that opens the jobs page on the given origin', () => {
    const href = bookmarkletHref('https://skilldb.example');
    expect(href.startsWith('javascript:')).toBe(true);
    expect(href).toContain('https://skilldb.example');
    expect(href).toContain('/jobs?jd=');
    expect(href).toContain(`slice(0,${JD_MAX})`);
  });
});

describe('readPrefill', () => {
  it('returns null when there is no jd', () => {
    expect(readPrefill('')).toBeNull();
    expect(readPrefill('?url=https%3A%2F%2Fa.example')).toBeNull();
    expect(readPrefill('?jd=%20%20')).toBeNull();
  });

  it('reads a jd without a url', () => {
    expect(readPrefill('?jd=Backend%20engineer')).toEqual({ jd: 'Backend engineer' });
  });

  it('reads a jd and url', () => {
    expect(readPrefill('?jd=Hiring&url=https%3A%2F%2Fa.example%2Fjob')).toEqual({
      jd: 'Hiring',
      url: 'https://a.example/job',
    });
  });

  it('truncates an oversize jd to JD_MAX', () => {
    const prefill = readPrefill(`?jd=${'x'.repeat(JD_MAX + 500)}`);
    expect(prefill?.jd).toHaveLength(JD_MAX);
  });
});
