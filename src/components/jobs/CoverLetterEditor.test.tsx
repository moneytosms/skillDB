import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../lib/db';
import { createCoverLetter, getCoverLetter } from '../../lib/coverLetter/store';
import { DEFAULT_BODY } from '../../lib/coverLetter/merge';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore, type ProfileData } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import type { CoverLetter } from '../../lib/coverLetter/types';
import { CoverLetterEditor } from './CoverLetterEditor';

const hasModel = vi.hoisted(() => ({ value: false }));
const aiRun = vi.hoisted(() => vi.fn());

vi.mock('../../lib/render', () => ({
  renderPdf: vi.fn(async () => new Uint8Array([1, 2, 3])),
  renderSvg: vi.fn(async () => '<svg></svg>'),
}));

vi.mock('../NeedsModel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../NeedsModel')>()),
  useHasModel: () => hasModel.value,
}));

vi.mock('../../lib/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/ai')>()),
  useAI: () => ({ run: aiRun, stop: vi.fn(), running: false }),
}));

const profile = {
  personalInfo: {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '',
    location: 'London',
    website: '',
    linkedin: '',
    github: '',
    leetcode: '',
    codeforces: '',
    summary: 'Engineer.',
  },
  experience: [],
  projects: [],
  education: [],
  skills: [],
  miscellaneous: [],
} as ProfileData;

const job = {
  id: 'j1',
  company: 'Acme',
  role: 'Staff Engineer',
  stage: 'wishlist',
  order: 0,
  tags: [],
  notes: '',
  createdAt: '',
  updatedAt: '',
} as Job;

let letter: CoverLetter;

beforeEach(async () => {
  hasModel.value = false;
  aiRun.mockReset();
  useStore.setState({
    apiKeys: emptyApiKeys(),
    preferences: { ...DEFAULT_PREFERENCES },
  });
  await db.coverLetters.clear();
  letter = await createCoverLetter({
    title: 'Test',
    body: 'Dear team at {{company}},',
  });
});

afterEach(cleanup);

const renderEditor = () =>
  render(
    <MemoryRouter>
      <CoverLetterEditor letter={letter} job={job} profile={profile} />
    </MemoryRouter>,
  );

describe('CoverLetterEditor', () => {
  it('previews the body with merge fields filled from the job and profile', () => {
    renderEditor();
    expect(screen.getByLabelText('Preview').textContent).toBe('Dear team at Acme,');
  });

  it('keeps an unknown merge field visible in the preview', () => {
    renderEditor();
    fireEvent.change(screen.getByLabelText('Body', { selector: 'textarea' }), {
      target: { value: 'Hi {{nickname}}' },
    });
    expect(screen.getByLabelText('Preview').textContent).toBe('Hi {{nickname}}');
  });

  it('autosaves edits to the database', async () => {
    renderEditor();
    fireEvent.change(screen.getByLabelText('Body', { selector: 'textarea' }), {
      target: { value: 'Saved text' },
    });
    await waitFor(async () => expect((await getCoverLetter(letter.id))?.body).toBe('Saved text'));
  });

  it('shows the locked AI state with no model configured', () => {
    renderEditor();
    expect(screen.getByText(/needs a model/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Draft with AI' })).toBeNull();
  });

  it('never replaces the body with an AI draft until Apply is pressed', async () => {
    hasModel.value = true;
    aiRun.mockResolvedValue('AI drafted paragraph.');
    renderEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Draft with AI' }));
    expect(await screen.findByText('AI drafted paragraph.')).toBeTruthy();
    const textarea = screen.getByLabelText('Body', {
      selector: 'textarea',
    }) as HTMLTextAreaElement;
    expect(textarea.value).toBe('Dear team at {{company}},');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(textarea.value).toBe('AI drafted paragraph.');
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  });

  it('discards an AI draft without changing the body', async () => {
    hasModel.value = true;
    aiRun.mockResolvedValue('AI drafted paragraph.');
    renderEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Draft with AI' }));
    await screen.findByRole('button', { name: 'Discard' });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
    expect(
      (
        screen.getByLabelText('Body', {
          selector: 'textarea',
        }) as HTMLTextAreaElement
      ).value,
    ).toBe('Dear team at {{company}},');
  });

  it('offers a chip for every merge field', () => {
    renderEditor();
    expect(screen.getByRole('button', { name: '{{company}}' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '{{skills}}' })).toBeTruthy();
    expect(DEFAULT_BODY).toContain('{{role}}');
  });
});
