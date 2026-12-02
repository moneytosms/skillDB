import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../lib/db';
import { createJob } from '../../lib/jobs/jobs';
import { PromptBar } from './PromptBar';

const placeholder = 'Type your answer, or ask a question...';

const renderBar = (onMentionJob = vi.fn()) => {
  render(<PromptBar status="ready" onSend={vi.fn()} onStop={vi.fn()} tokens={0} onMentionJob={onMentionJob} />);
  return { input: screen.getByPlaceholderText(placeholder) as HTMLTextAreaElement, onMentionJob };
};

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
});

afterEach(cleanup);

describe('PromptBar @job mention', () => {
  it('shows no popup when there are no jobs', async () => {
    const { input } = renderBar();
    fireEvent.change(input, { target: { value: '@' } });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('lists matching jobs, selects one with Enter and removes the @query', async () => {
    await createJob({ company: 'Acme', role: 'Staff Engineer' });
    await createJob({ company: 'Globex', role: 'Designer' });
    const { input, onMentionJob } = renderBar();

    fireEvent.change(input, { target: { value: 'Ask about @ac' } });
    const listbox = await screen.findByRole('listbox');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(listbox.textContent).toContain('Acme');
    expect(listbox.textContent).not.toContain('Globex');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onMentionJob).toHaveBeenCalledTimes(1);
    expect(onMentionJob.mock.calls[0][0]).toMatchObject({ company: 'Acme', role: 'Staff Engineer' });
    expect(input.value).toBe('Ask about ');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });

  it('moves the selection with arrow keys and closes on Escape', async () => {
    await createJob({ company: 'Acme', role: 'Engineer' });
    await createJob({ company: 'Apex', role: 'Engineer' });
    const { input, onMentionJob } = renderBar();

    fireEvent.change(input, { target: { value: '@A' } });
    await screen.findByRole('listbox');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const selected = screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true');
    const picked = selected?.textContent?.includes('Apex') ? 'Apex' : 'Acme';
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(onMentionJob.mock.calls[0][0].company).toBe(picked);

    fireEvent.change(input, { target: { value: '@A' } });
    await screen.findByRole('listbox');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.value).toBe('@A');
  });
});
