import { describe, expect, it, vi } from 'vitest';
import { fetchRepoProject } from './useOmniboxActions';

describe('fetchRepoProject', () => {
  it('turns a public repo into a project draft', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ name: 'skillDB', description: 'Resume vault', html_url: 'https://github.com/a/skillDB', language: 'TypeScript', topics: ['resume', 'typst'] })));
    expect(await fetchRepoProject('a', 'skillDB', fetcher as typeof fetch)).toEqual({
      name: 'skillDB', description: 'Resume vault', link: 'https://github.com/a/skillDB', technologies: ['TypeScript', 'resume', 'typst'],
    });
    expect(fetcher).toHaveBeenCalledWith('https://api.github.com/repos/a/skillDB');
  });

  it('explains a missing or private repo', async () => {
    const fetcher = vi.fn(async () => new Response('', { status: 404 }));
    await expect(fetchRepoProject('a', 'nope', fetcher as typeof fetch)).rejects.toThrow(/not found or is private/);
  });
});
