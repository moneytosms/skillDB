import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { bookmarkletHref } from '../../lib/bookmarklet';
import JobTracker from './JobTracker';
import { db } from '../../lib/db';
import { createJob } from '../../lib/jobs/jobs';
import { DEFAULT_STAGES } from '../../lib/jobs/stages';
import { DEFAULT_PREFERENCES, useStore } from '../../store/useStore';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
  useStore.setState({ preferences: { ...DEFAULT_PREFERENCES } });
});
afterEach(cleanup);

describe('Settings > Job tracker', () => {
  it('renames a stage and keeps its id', async () => {
    const user = userEvent.setup();
    render(<JobTracker />);
    const input = screen.getByLabelText('Name of stage 1');
    await user.clear(input);
    await user.type(input, 'Saved{Enter}');
    await waitFor(() => expect(useStore.getState().preferences.jobStages?.[0]).toEqual({ ...DEFAULT_STAGES[0], label: 'Saved' }));
    expect(useStore.getState().preferences.jobStages?.map((s) => s.id)).toEqual(DEFAULT_STAGES.map((s) => s.id));
  });

  it('adds a stage with a unique slug id', async () => {
    const user = userEvent.setup();
    render(<JobTracker />);
    await user.type(screen.getByLabelText('New stage name'), 'Offer');
    await user.click(screen.getByRole('button', { name: 'Add stage' }));
    const stages = useStore.getState().preferences.jobStages!;
    // 'offer' is already a default stage id, so the new one gets a suffix.
    expect(stages.at(-1)).toEqual({ id: 'offer-2', label: 'Offer' });
    expect(stages).toHaveLength(DEFAULT_STAGES.length + 1);
  });

  it('moves a stage with jobs into another stage before deleting it', async () => {
    const user = userEvent.setup();
    const first = DEFAULT_STAGES[0];
    const second = DEFAULT_STAGES[1];
    const job = await createJob({ company: 'Acme', role: 'Engineer' });
    expect(job.stage).toBe(first.id);

    render(<JobTracker />);
    await user.click(screen.getByRole('button', { name: `Delete ${first.label}` }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Move jobs to'), second.id);
    await user.click(within(dialog).getByRole('button', { name: 'Move jobs and delete stage' }));

    await waitFor(() => expect(useStore.getState().preferences.jobStages?.some((s) => s.id === first.id)).toBe(false));
    expect((await db.jobs.get(job.id))?.stage).toBe(second.id);
  });

  it('deletes an unused stage without asking', async () => {
    const user = userEvent.setup();
    render(<JobTracker />);
    const last = DEFAULT_STAGES.at(-1)!;
    await user.click(screen.getByRole('button', { name: `Delete ${last.label}` }));
    await waitFor(() => expect(useStore.getState().preferences.jobStages?.some((s) => s.id === last.id)).toBe(false));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers the save-to-skillDB bookmarklet and copies it', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<JobTracker />);
    const link = screen.getByRole('link', { name: 'Save to skillDB' });
    const href = link.getAttribute('href') ?? '';
    expect(href.startsWith('javascript:')).toBe(true);
    expect(href).toBe(bookmarkletHref(window.location.origin));
    await user.click(screen.getByRole('button', { name: 'Copy bookmarklet' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(href));
    expect(toast.success).toHaveBeenCalledWith('Bookmarklet copied');
    vi.unstubAllGlobals();
  });
});
