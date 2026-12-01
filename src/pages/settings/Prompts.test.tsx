import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import Prompts from './Prompts';
import { PROMPTS, getPrompt, promptDef } from '../../lib/ai/prompts';
import { DEFAULT_PREFERENCES, useStore } from '../../store/useStore';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const editorFor = (label: string) => screen.getByLabelText(label).closest('div.flex-col') as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  useStore.setState({ preferences: { ...DEFAULT_PREFERENCES, prompts: {} } });
});
afterEach(cleanup);

describe('Settings > Prompts', () => {
  it('shows every prompt with its default text', () => {
    render(<Prompts />);
    expect(screen.getByRole('heading', { name: 'Coach presets' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'AI tasks' })).toBeTruthy();
    for (const def of PROMPTS) {
      expect((screen.getByLabelText(def.label) as HTMLTextAreaElement).value).toBe(def.default);
    }
  });

  it('autosaves an edit as an override and marks it modified', async () => {
    render(<Prompts />);
    fireEvent.change(screen.getByLabelText('Bullet rewrite'), { target: { value: 'Be terse.' } });
    await waitFor(() => expect(useStore.getState().preferences.prompts?.rewrite).toBe('Be terse.'));
    expect(getPrompt('rewrite')).toBe('Be terse.');
    expect(within(editorFor('Bullet rewrite')).getByText('Modified')).toBeTruthy();
  });

  it('removes the override when the text equals the default again', async () => {
    useStore.getState().updatePreferences({ prompts: { rewrite: 'Be terse.' } });
    render(<Prompts />);
    fireEvent.change(screen.getByLabelText('Bullet rewrite'), { target: { value: promptDef('rewrite').default } });
    await waitFor(() => expect(useStore.getState().preferences.prompts).toEqual({}));
  });

  it('resets one prompt to default with undo', async () => {
    const user = userEvent.setup();
    useStore.getState().updatePreferences({ prompts: { rewrite: 'Be terse.', coach: 'Hi' } });
    render(<Prompts />);
    await user.click(within(editorFor('Bullet rewrite')).getByRole('button', { name: 'Reset to default' }));
    expect(useStore.getState().preferences.prompts).toEqual({ coach: 'Hi' });
    expect((screen.getByLabelText('Bullet rewrite') as HTMLTextAreaElement).value).toBe(promptDef('rewrite').default);

    const [, opts] = vi.mocked(toast.success).mock.calls[0];
    (opts as unknown as { action: { onClick: () => void } }).action.onClick();
    expect(useStore.getState().preferences.prompts).toEqual({ coach: 'Hi', rewrite: 'Be terse.' });
    await waitFor(() => expect((screen.getByLabelText('Bullet rewrite') as HTMLTextAreaElement).value).toBe('Be terse.'));
  });

  it('resets all prompts after confirming', async () => {
    const user = userEvent.setup();
    useStore.getState().updatePreferences({ prompts: { rewrite: 'Be terse.', coach: 'Hi' } });
    render(<Prompts />);
    await user.click(screen.getByRole('button', { name: 'Reset all' }));
    const confirm = screen.getAllByRole('button', { name: 'Reset all' }).at(-1)!;
    await user.click(confirm);
    expect(useStore.getState().preferences.prompts).toEqual({});
    expect((screen.getByLabelText('Coach (general)') as HTMLTextAreaElement).value).toBe(promptDef('coach').default);
  });
});
