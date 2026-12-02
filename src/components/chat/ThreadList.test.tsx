import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThreadList } from './ThreadList';
import { createThread, getThread, updateThread } from '../../lib/chat/threads';
import { db } from '../../lib/db';

beforeEach(() => db.threads.clear());
afterEach(cleanup);

const rowTitles = () => screen.queryAllByRole('listitem').map((li) => li.textContent);

describe('ThreadList', () => {
  it('searches by message text', async () => {
    await createThread('coach', 'Salary talk');
    const b = await createThread('coach', 'Other');
    await updateThread(b.id, { messages: [{ id: 'm1', role: 'user', parts: [{ type: 'text', text: 'Kubernetes question' }] }] });

    render(<ThreadList onSelect={() => {}} />);
    await waitFor(() => expect(rowTitles()).toHaveLength(2));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search chats' }), { target: { value: 'kubernetes' } });
    await waitFor(() => expect(rowTitles()).toEqual(['Other']));
  });

  it('renames, pins and deletes', async () => {
    const a = await createThread('coach', 'First');
    const b = await createThread('coach', 'Second');
    const onSelect = vi.fn();
    render(<ThreadList activeId={b.id} onSelect={onSelect} />);
    await screen.findByText('First');

    fireEvent.click(screen.getByRole('button', { name: 'Rename First' }));
    const input = screen.getByRole('textbox', { name: 'Chat title' });
    fireEvent.change(input, { target: { value: 'Renamed' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByText('Renamed');
    expect((await getThread(a.id))?.title).toBe('Renamed');

    fireEvent.click(screen.getByRole('button', { name: 'Pin Renamed' }));
    await waitFor(async () => expect((await getThread(a.id))?.pinned).toBe(true));
    await waitFor(() => expect(rowTitles()[0]).toBe('Renamed'));

    fireEvent.click(screen.getByRole('button', { name: 'Delete Second' }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: a.id })));
    expect(await getThread(b.id)).toBeUndefined();
  });

  it('creates a new chat', async () => {
    const onSelect = vi.fn();
    render(<ThreadList onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Coach \(general\)/ }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ title: 'New chat', preset: 'coach' })));
  });

  it('starts a chat from a preset', async () => {
    const onSelect = vi.fn();
    render(<ThreadList onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Salary negotiation/ }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ title: 'Salary negotiation', preset: 'coach-salary' })));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
