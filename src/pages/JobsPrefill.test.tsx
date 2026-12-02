import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Jobs from './Jobs';
import { db } from '../lib/db';
import { extractJob } from '../lib/jobs/extract';
import { listJobs } from '../lib/jobs/jobs';

const JD = `Senior Backend Engineer\nAcme Corp \u00b7 San Francisco, CA \u00b7 Hybrid\nSalary: $150,000 - $190,000 per year\n\nAbout Acme Corp\nWe build payments infrastructure.\nApply at https://jobs.example.com/1.`;

function SearchProbe() {
  const location = useLocation();
  return <div data-testid="search">{location.search}</div>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/jobs"
          element={
            <>
              <Jobs />
              <SearchProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

beforeAll(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
});

afterEach(cleanup);

describe('Jobs prefill from the bookmarklet', () => {
  it('opens the job form with the description and link filled in, then clears the params', async () => {
    const q = `?jd=${encodeURIComponent(JD)}&url=${encodeURIComponent('https://jobs.example.com/1')}`;
    renderAt(`/jobs${q}`);

    const jd = await screen.findByPlaceholderText('Paste the posting text here');
    expect((jd as HTMLTextAreaElement).value).toBe(JD);
    expect((screen.getByRole('textbox', { name: /Link/ }) as HTMLInputElement).value).toBe('https://jobs.example.com/1');
    const found = extractJob(JD);
    expect(found.company).toBe('Acme Corp');
    expect(found.role).toBe('Senior Backend Engineer');
    expect((screen.getByRole('textbox', { name: /Company/ }) as HTMLInputElement).value).toBe(found.company ?? '');
    expect((screen.getByRole('textbox', { name: /Role/ }) as HTMLInputElement).value).toBe(found.role ?? '');

    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe(''));
    expect(await listJobs()).toHaveLength(0);
  });

  it('ignores a javascript: url and opens the form with an empty link', async () => {
    renderAt(`/jobs?jd=${encodeURIComponent('Backend engineer at Acme Corp')}&url=${encodeURIComponent('javascript:alert(1)')}`);

    await screen.findByPlaceholderText('Paste the posting text here');
    expect((screen.getByRole('textbox', { name: /Link/ }) as HTMLInputElement).value).toBe('');
  });

  it('does not open the form without a jd', async () => {
    renderAt('/jobs');
    expect(await screen.findByRole('heading', { name: 'Jobs' })).toBeTruthy();
    expect(screen.queryByPlaceholderText('Paste the posting text here')).toBeNull();
  });
});
