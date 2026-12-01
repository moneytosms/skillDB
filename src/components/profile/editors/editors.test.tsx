import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '@/src/store/useStore';
import { emptyProfile } from '@/src/lib/profile';
import { ExperienceEditor } from './ExperienceEditor';

beforeEach(() => {
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES }, profile: emptyProfile() });
  useStore.getState().addExperience({ company: '', role: '', startDate: '', endDate: '', current: false, bullets: [] });
});

afterEach(cleanup);

const renderEditor = () =>
  render(
    <MemoryRouter>
      <ExperienceEditor />
    </MemoryRouter>,
  );

const experience = () => useStore.getState().profile.experience[0];

describe('profile editors', () => {
  it('saves an experience field to the store as you type, with no Save button', async () => {
    renderEditor();
    await userEvent.type(screen.getByPlaceholderText('Acme Corp'), 'Initech');
    expect(experience().company).toBe('Initech');
    expect(screen.queryByRole('button', { name: /^(save|update)/i })).toBeNull();
  });

  it('adds a bullet and saves its text', async () => {
    renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Add bullet' }));
    const bullet = screen.getByRole('textbox', { name: 'Bullet 1' });
    expect(document.activeElement).toBe(bullet);
    await userEvent.type(bullet, 'Cut p99 latency by 40%');
    expect(experience().bullets).toHaveLength(1);
    expect(experience().bullets[0].text).toBe('Cut p99 latency by 40%');
  });

  it('locks Rewrite when no model is configured', async () => {
    renderEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Add bullet' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Bullet 1' }), 'Helped with the API');
    const rewrite = screen.getByRole('button', { name: /Rewrite/ });
    expect(rewrite.hasAttribute('disabled')).toBe(true);
    expect(rewrite.getAttribute('title')).toBe('Add an AI model in Settings to rewrite');
  });
});
