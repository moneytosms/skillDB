import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

const usage = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 2, text: 2, reasoning: 0 },
};
const mockModel = new MockLanguageModelV4({
  doStream: async () => ({
    stream: simulateReadableStream({
      initialDelayInMs: 50,
      chunkDelayInMs: 50,
      chunks: [
        { type: 'text-start', id: '1' },
        { type: 'text-delta', id: '1', delta: 'Hello ' },
        { type: 'text-delta', id: '1', delta: 'there' },
        { type: 'text-end', id: '1' },
        {
          type: 'finish',
          finishReason: { unified: 'stop', raw: 'stop' },
          usage,
        },
      ],
    }),
  }),
} as never);

vi.mock('../../lib/ai/taskModel', () => ({ taskModel: () => mockModel }));

import { ChatView } from './ChatView';
import { createThread, getThread, messageText } from '../../lib/chat/threads';
import { db } from '../../lib/db';
import { getPrompt } from '../../lib/ai/prompts';
import { intensityBlock, DEFEND_PRESET } from '../../lib/chat/coachMode';
import { useStore } from '../../store/useStore';

type PromptMessage = { role: string; content: unknown };
const callPrompt = (i: number) => mockModel.doStreamCalls[i].prompt as unknown as PromptMessage[];
const systemOf = (i: number) => String(callPrompt(i).find((m) => m.role === 'system')?.content ?? '');

async function sendAndWait(text: string) {
  fireEvent.change(screen.getByPlaceholderText('Type your answer, or ask a question...'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await screen.findByRole('button', { name: 'Stop' });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });
}

const demoProject = {
  id: 'p1',
  name: 'Payments API',
  description: 'Ledger service',
  technologies: ['Go'],
};
const originalProjects = useStore.getState().profile.projects;

beforeEach(() => db.threads.clear());
afterEach(() => {
  cleanup();
  useStore.setState({
    profile: { ...useStore.getState().profile, projects: originalProjects },
  });
});

describe('ChatView', () => {
  it('streams a reply, shows Stop while streaming, and persists the thread', async () => {
    const thread = await createThread('coach');
    const onSaved = vi.fn();
    render(<ChatView thread={thread} onSaved={onSaved} />);

    fireEvent.change(screen.getByPlaceholderText('Type your answer, or ask a question...'), { target: { value: 'Mock me please' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('button', { name: 'Stop' })).toBeTruthy();
    expect(await screen.findByText('Hello there', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy());

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const saved = await getThread(thread.id);
    expect(saved?.messages.map((m) => [m.role, messageText(m)])).toEqual([
      ['user', 'Mock me please'],
      ['assistant', 'Hello there'],
    ]);
    expect(saved?.title).toBe('Mock me please');
  });

  it('shows message actions', async () => {
    const thread = await createThread('coach');
    thread.messages = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Hello' }] },
    ];
    render(<ChatView thread={thread} />);
    expect(screen.getAllByRole('button', { name: 'Copy message' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Edit and resend' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Branch from here' })).toHaveLength(2);
  });

  it('branches into a new thread up to the message', async () => {
    const thread = await createThread('coach');
    thread.messages = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Hello' }] },
    ];
    const onSelectThread = vi.fn();
    render(<ChatView thread={thread} onSelectThread={onSelectThread} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Branch from here' })[0]);
    await waitFor(() => expect(onSelectThread).toHaveBeenCalled());
    const branch = onSelectThread.mock.calls[0][0];
    expect(branch.id).not.toBe(thread.id);
    expect(branch.messages.map((m: { id: string }) => m.id)).toEqual(['u1']);
  });

  it('sends the preset prompt and picks up a profile toggle after mount', async () => {
    const thread = await createThread('coach-salary', 'Salary negotiation');
    render(<ChatView thread={thread} />);
    expect(screen.getAllByText('Salary negotiation').length).toBeGreaterThan(0);

    const start = mockModel.doStreamCalls.length;
    await sendAndWait('First');
    expect(systemOf(start)).toContain(getPrompt('coach-salary'));
    expect(systemOf(start)).toContain('User profile (JSON');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Include my profile' }));
    await waitFor(async () => expect((await getThread(thread.id))?.includeProfile).toBe(false));
    await sendAndWait('Second');
    expect(systemOf(start + 1)).toContain(getPrompt('coach-salary'));
    expect(systemOf(start + 1)).not.toContain('User profile (JSON');
  });

  it('switches the preset of an empty thread from a preset card', async () => {
    const thread = await createThread('coach');
    render(<ChatView thread={thread} />);
    fireEvent.click(screen.getByRole('button', { name: /Technical drill/ }));
    await waitFor(async () => expect((await getThread(thread.id))?.preset).toBe('coach-technical-drill'));

    const start = mockModel.doStreamCalls.length;
    await sendAndWait('Go');
    expect(systemOf(start)).toContain(getPrompt('coach-technical-drill'));
  });

  it('sends attached file text to the model and shows it as a chip', async () => {
    const thread = await createThread('coach');
    render(<ChatView thread={thread} />);
    const file = new File(['Staff Rust engineer, payments team'], 'job.txt', {
      type: 'text/plain',
    });
    fireEvent.change(screen.getByTestId('attach-input'), {
      target: { files: [file] },
    });
    expect(await screen.findByRole('button', { name: 'Remove job.txt' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Reading...')).toBeNull());
    await waitFor(() => expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(false));

    const start = mockModel.doStreamCalls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });

    const prompt = JSON.stringify(callPrompt(start));
    expect(prompt).toContain('Staff Rust engineer, payments team');
    expect(prompt).toContain('See the attached file.');
    expect(screen.getByText('Attached: job.txt')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove job.txt' })).toBeNull();
  });

  it('changing intensity updates the next system prompt and persists the settings', async () => {
    const thread = await createThread('coach');
    render(<ChatView thread={thread} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Grill' }));
    await waitFor(async () => expect((await getThread(thread.id))?.settings?.intensity).toBe('grill'));

    const start = mockModel.doStreamCalls.length;
    await sendAndWait('Ready');
    expect(systemOf(start)).toContain(intensityBlock('grill'));
    expect(systemOf(start)).not.toContain(intensityBlock('standard'));
  });

  it('defend preset shows the project select and Start defence sends the kickoff with the project', async () => {
    useStore.setState({
      profile: { ...useStore.getState().profile, projects: [demoProject] },
    });
    const thread = await createThread(DEFEND_PRESET);
    thread.settings = {
      intensity: 'standard',
      style: 'mixed',
      focus: [],
      projectId: 'p1',
    };
    render(<ChatView thread={thread} />);

    expect((screen.getByRole('combobox', { name: 'Project' }) as HTMLSelectElement).value).toBe('p1');
    const start = mockModel.doStreamCalls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Start defence' }));

    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });
    const user = callPrompt(start).filter((m) => m.role === 'user');
    expect(JSON.stringify(user)).toContain('Begin the session. Ask your first question.');
    expect(systemOf(start)).toContain('Project under defence:');
    expect(systemOf(start)).toContain('Name: Payments API');
  });

  it('titles a thread from the typed text when the first message has an attachment', async () => {
    const thread = await createThread('coach');
    render(<ChatView thread={thread} />);
    const file = new File(['Staff Rust engineer, payments team'], 'job.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('attach-input'), { target: { files: [file] } });
    await screen.findByRole('button', { name: 'Remove job.txt' });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Type your answer, or ask a question...'), { target: { value: 'Review my CV' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });
    await waitFor(async () => expect((await getThread(thread.id))?.title).toBe('Review my CV'));
  });

  it('titles a defend thread after its project once the first turn ends', async () => {
    useStore.setState({
      profile: { ...useStore.getState().profile, projects: [demoProject] },
    });
    const thread = await createThread(DEFEND_PRESET);
    thread.settings = {
      intensity: 'standard',
      style: 'mixed',
      focus: [],
      projectId: 'p1',
    };
    render(<ChatView thread={thread} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start defence' }));
    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });
    await waitFor(async () => expect((await getThread(thread.id))?.title).toBe('Defend: Payments API'));
  });

  it('titles a defend thread with no project selected as Defend my project', async () => {
    const thread = await createThread(DEFEND_PRESET);
    render(
      <MemoryRouter>
        <ChatView thread={thread} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start defence' }));
    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy(), { timeout: 3000 });
    await waitFor(async () => expect((await getThread(thread.id))?.title).toBe('Defend my project'));
  });

  it('shows the defend empty-state copy only for the defend preset', async () => {
    useStore.setState({
      profile: { ...useStore.getState().profile, projects: [demoProject] },
    });
    const defend = await createThread(DEFEND_PRESET);
    const { unmount } = render(<ChatView thread={defend} />);
    expect(screen.getByText('Choose a project above, then start the defence.')).toBeTruthy();
    expect(screen.queryByText('Pick a focus for this chat, or just start typing.')).toBeNull();
    unmount();

    const coach = await createThread('coach');
    render(<ChatView thread={coach} />);
    expect(screen.getByText('Pick a focus for this chat, or just start typing.')).toBeTruthy();
    expect(screen.queryByText('Choose a project above, then start the defence.')).toBeNull();
  });

  it('collapses the settings bar once the thread has messages', async () => {
    const thread = await createThread('coach');
    thread.messages = [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Hello' }] },
    ];
    render(<ChatView thread={thread} />);
    expect(screen.queryByRole('radiogroup', { name: 'Intensity' })).toBeNull();
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(edit);
    expect(screen.getByRole('radiogroup', { name: 'Intensity' })).toBeTruthy();
  });

  it('Export prompt opens the dialog with the prompt text', async () => {
    const thread = await createThread('coach');
    render(<ChatView thread={thread} />);
    fireEvent.click(screen.getByRole('button', { name: 'Export prompt' }));
    expect(await screen.findByText(/## Start/)).toBeTruthy();
  });
});
