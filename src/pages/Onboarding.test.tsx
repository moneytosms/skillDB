import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import sample from '@jsonresume/schema/sample.resume.json';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../store/useStore';
import { emptyProfile } from '../lib/profile';
import { db } from '../lib/db';
import { getSetting } from '../lib/storageGuard';
import Onboarding from './Onboarding';

beforeEach(async () => {
  await db.settings.clear();
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES }, profile: emptyProfile(), backups: [], resumes: [] });
});
afterEach(cleanup);

const renderWizard = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/welcome', state }]}>
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const file = (text: string, name = 'resume.json') => new File([text], name, { type: 'application/json' });

describe('onboarding wizard', () => {
  it('takes a new user from a JSON Resume file to a populated vault without AI', async () => {
    renderWizard();
    expect((screen.getByRole('button', { name: /import a resume file/i }) as HTMLButtonElement).disabled).toBe(false); // works without a model
    await userEvent.upload(screen.getByLabelText(/choose a backup or json resume/i), file(JSON.stringify(sample)));
    expect(await screen.findByText('What skillDB found')).toBeTruthy();
    expect(screen.getByText(/Experience \(\d+\)/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /add to my vault/i }));
    expect(useStore.getState().profile.personalInfo.name).toBe(sample.basics.name);
    expect(useStore.getState().profile.experience.length).toBe(sample.work.length);
    expect(useStore.getState().backups).toHaveLength(1); // snapshot before apply
    await userEvent.click(screen.getByRole('button', { name: /finish/i }));
    expect(await screen.findByText('Your vault is ready')).toBeTruthy();
    expect(await getSetting<string | null>('onboardedAt', null)).toBeTruthy();
  });

  it('shows a clear error for a file it cannot read and writes nothing', async () => {
    renderWizard();
    await userEvent.upload(screen.getByLabelText(/choose a backup or json resume/i), file('{"hello": 1}'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not a skillDB export or JSON Resume/);
    expect(useStore.getState().profile).toEqual(emptyProfile());
  });

  it('can be skipped, which marks setup done', async () => {
    renderWizard();
    await userEvent.click(screen.getByRole('button', { name: /skip setup/i }));
    expect(await screen.findByText('home page')).toBeTruthy();
    await waitFor(async () => expect(await getSetting<string | null>('onboardedAt', null)).toBeTruthy());
  });

  it('starts from scratch with guided editors that save as you type', async () => {
    renderWizard();
    await userEvent.click(screen.getByRole('button', { name: /^start from scratch/i }));
    expect(screen.getByText('Who you are')).toBeTruthy();
    expect(screen.getByText('Your most recent role')).toBeTruthy();
  });

  it('opens straight at review when the omnibox hands over a file', async () => {
    renderWizard({ importText: JSON.stringify(sample) });
    expect(await screen.findByText('What skillDB found')).toBeTruthy();
  });
});
