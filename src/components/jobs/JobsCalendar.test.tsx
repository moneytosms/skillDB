import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { format } from 'date-fns';
import { JobsCalendar } from './JobsCalendar';
import type { Job } from '../../lib/jobs/types';

const job = (over: Partial<Job>): Job => ({
  id: 'j1',
  company: 'Acme',
  role: 'Engineer',
  stage: 'interview',
  order: 0,
  tags: [],
  notes: '',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  ...over,
});

describe('JobsCalendar', () => {
  afterEach(cleanup);

  it('renders a next action on its due day and opens the job on click', () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const onOpen = vi.fn();
    const { container } = render(
      <JobsCalendar jobs={[job({ nextAction: { text: 'Send thanks', due: today } })]} onOpen={onOpen} />,
    );
    const cell = container.querySelector(`[data-date="${today}"]`) as HTMLElement;
    expect(cell).not.toBeNull();
    const button = within(cell).getByRole('button', {
      name: 'Acme: Send thanks',
    });
    button.click();
    expect(onOpen).toHaveBeenCalledWith('j1');
  });

  it('counts jobs without a due date and offers month navigation', () => {
    render(<JobsCalendar jobs={[job({ id: 'a' }), job({ id: 'b', nextAction: { text: 'x' } })]} onOpen={() => {}} />);
    expect(screen.getByText(/2 jobs have no next action date/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export .ics/ })).toBeTruthy();
  });
});
