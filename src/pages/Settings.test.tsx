import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import Settings, { SETTINGS_SECTIONS } from './Settings';
import { useStore } from '../store/useStore';

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings/:section?" element={<Settings />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Settings', () => {
  it('gives every section its own route', () => {
    for (const { slug, label } of SETTINGS_SECTIONS) {
      renderAt(`/settings/${slug}`);
      expect(screen.getByRole('heading', { level: 2, name: label })).toBeTruthy();
      cleanup();
    }
  });

  it('redirects /settings to General', () => {
    renderAt('/settings');
    expect(screen.getByRole('heading', { level: 2, name: 'General' })).toBeTruthy();
  });

  it('reset needs the typed word RESET', async () => {
    const user = userEvent.setup();
    useStore.getState().updatePreferences({ displayName: 'Sam' });
    renderAt('/settings/data');
    await user.click(screen.getByRole('button', { name: /Delete everything/ }));
    const confirm = screen.getAllByRole('button', { name: 'Delete everything' }).at(-1)!;
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByRole('textbox'), 'RESET');
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    await user.click(confirm);
    expect(useStore.getState().preferences.displayName).toBe('');
  });
});
