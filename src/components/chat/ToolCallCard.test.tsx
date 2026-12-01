import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '@/src/store/useStore';
import { emptyProfile } from '@/src/lib/profile';
import type { CoachToolName } from '@/src/lib/ai/coachTools';
import { ToolCallCard } from './ToolCallCard';

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

beforeEach(() => {
  vi.clearAllMocks();
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES }, profile: emptyProfile(), backups: [] });
  useStore.getState().addExperience({
    company: 'Acme',
    role: 'Engineer',
    startDate: '2022-01',
    endDate: '',
    current: true,
    bullets: [{ id: 'b1', text: 'Built things', skills: ['Go'], metric: '2M users' }],
  });
  useStore.getState().addSkill({ category: 'Languages', items: ['Go'] });
});

afterEach(cleanup);

const inputs = (): Record<CoachToolName, unknown> => ({
  addProject: { name: 'skillDB', description: 'Resume builder', technologies: ['React'] },
  updateBullet: { experienceId: useStore.getState().profile.experience[0].id, bulletId: 'b1', text: 'Shipped billing' },
  addExperience: { company: 'Initech', role: 'Intern', startDate: 'May 2020', endDate: 'Aug 2020', current: false, bullets: ['Wrote reports'] },
  addSkill: { category: 'Languages', items: ['Rust'] },
});

const tools: CoachToolName[] = ['addProject', 'updateBullet', 'addExperience', 'addSkill'];

const snapshot = () => structuredClone({ profile: useStore.getState().profile, backups: useStore.getState().backups });

describe('ToolCallCard', () => {
  it('shows a skeleton while the input streams', () => {
    render(<ToolCallCard toolName="addProject" toolCallId="c1" input={undefined} state="input-streaming" onDecide={vi.fn()} />);
    expect(screen.getByText('Drafting a proposed change...')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  });

  it.each(tools)('%s: never writes on render or Discard', async (tool) => {
    const before = snapshot();
    const onDecide = vi.fn();
    render(<ToolCallCard toolName={tool} toolCallId="c1" input={inputs()[tool]} state="input-available" onDecide={onDecide} />);
    expect(snapshot()).toEqual(before);
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onDecide).toHaveBeenCalledWith({ status: 'discarded' });
    expect(snapshot()).toEqual(before);
  });

  it.each(tools)('%s: Apply writes and reports applied with an Undo toast', async (tool) => {
    const before = snapshot();
    const onDecide = vi.fn();
    render(<ToolCallCard toolName={tool} toolCallId="c1" input={inputs()[tool]} state="input-available" onDecide={onDecide} />);
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onDecide).toHaveBeenCalledWith({ status: 'applied' });
    expect(useStore.getState().profile).not.toEqual(before.profile);
    expect(toastMock.success).toHaveBeenCalledTimes(1);
    const [message, opts] = toastMock.success.mock.calls[0];
    expect(message).toBe('Applied to Vault');
    expect(opts.action.label).toBe('Undo');
    opts.action.onClick();
    expect(useStore.getState().profile).toEqual(before.profile);
  });

  it('shows the old bullet struck through next to the new one', () => {
    render(<ToolCallCard toolName="updateBullet" toolCallId="c1" input={inputs().updateBullet} state="input-available" onDecide={vi.fn()} />);
    expect(screen.getByText('Reword bullet at Acme')).toBeTruthy();
    expect(screen.getByText('Built things').closest('dd')?.className).toContain('line-through');
    expect(screen.getByText('Shipped billing')).toBeTruthy();
  });

  it('disables Apply when the bullet is gone', () => {
    const input = { experienceId: useStore.getState().profile.experience[0].id, bulletId: 'gone', text: 'x' };
    render(<ToolCallCard toolName="updateBullet" toolCallId="c1" input={input} state="input-available" onDecide={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toBe('That bullet no longer exists in your vault.');
    expect((screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the decision and no buttons once decided', () => {
    render(
      <ToolCallCard toolName="addProject" toolCallId="c1" input={inputs().addProject} state="output-available" output={{ status: 'applied' }} onDecide={vi.fn()} />,
    );
    expect(screen.getByText('Applied')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
