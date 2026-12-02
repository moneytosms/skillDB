import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/ai/mockInterview', () => ({
  nextQuestion: vi.fn(async ({ asked }: { asked: string[] }) => `Question number ${asked.length + 1}?`),
  gradeAnswer: vi.fn(async () => ({
    scores: { situation: 4, task: 3, action: 5, result: 2, clarity: 4 },
    feedback: 'Clear actions, vague result.',
    stronger: 'Name the metric you moved.',
  })),
  summarize: vi.fn(async () => '## Overall\nSolid session.'),
}));
vi.mock('../../lib/chat/threads', () => ({ updateThread: vi.fn(async () => undefined) }));

import { MockInterview } from './MockInterview';
import { updateThread, type Thread } from '../../lib/chat/threads';
import { gradeAnswer } from '../../lib/ai/mockInterview';

const thread: Thread = {
  id: 't1',
  title: 'Mock',
  preset: 'coach-mock-interview',
  pinned: false,
  includeProfile: true,
  messages: [],
  createdAt: '',
  updatedAt: '',
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

async function answer(text: string) {
  fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
  await screen.findByText('Clear actions, vague result.');
}

describe('MockInterview', () => {
  it('runs setup, three questions and saves the summary on the thread', async () => {
    const onFinished = vi.fn();
    render(<MockInterview thread={thread} onFinished={onFinished} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Number of questions'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Role or company'), { target: { value: 'Acme' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    for (let k = 1; k <= 3; k++) {
      await screen.findByText(`Question number ${k}?`);
      expect(screen.getByText(`Question ${k} of 3`)).toBeTruthy();
      await answer(`Answer ${k}`);
      fireEvent.click(screen.getByRole('button', { name: k === 3 ? 'Finish' : 'Next question' }));
    }

    await screen.findByText('Solid session.');
    expect(updateThread).toHaveBeenCalledWith('t1', { summary: '## Overall\nSolid session.' });
    expect(onFinished).toHaveBeenCalledWith('## Overall\nSolid session.');
    expect(gradeAnswer).toHaveBeenCalledTimes(3);
  });

  it('shows a running timer and the rubric after submit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<MockInterview thread={thread} onFinished={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('Question number 1?');
    expect(screen.getByText('Aim for under 2:00')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByLabelText('Time elapsed').textContent).toBe('0:05');

    await answer('My answer');
    expect(screen.getAllByText('4 / 5')).toHaveLength(2);
    expect(screen.getByText('2 / 5')).toBeTruthy();
    expect(screen.getByText('Name the metric you moved.')).toBeTruthy();
    const frozen = screen.getByLabelText('Time elapsed').textContent;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByLabelText('Time elapsed').textContent).toBe(frozen);
  });

  it('says Over 2:00 past two minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<MockInterview thread={thread} onFinished={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('Question number 1?');
    act(() => {
      vi.advanceTimersByTime(121000);
    });
    await waitFor(() => expect(screen.getByText('Over 2:00')).toBeTruthy());
  });
});
