import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NeedsModel } from './NeedsModel';
import InterviewChat from '../pages/InterviewChat';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../store/useStore';

beforeAll(() => {
  // jsdom has no scrollIntoView; InterviewChat scrolls its thread on mount.
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES } });
});

afterEach(cleanup);

const renderChat = () =>
  render(
    <MemoryRouter>
      <InterviewChat />
    </MemoryRouter>,
  );

describe('AI locked state', () => {
  it('shows the locked state with working links when no keys are set', () => {
    renderChat();
    expect(screen.getByRole('heading', { name: 'Interview Coach needs a model' })).toBeTruthy();

    const expected: Record<string, string> = {
      'Add a Gemini key': '/settings/providers?open=gemini',
      'Add a Groq key': '/settings/providers?open=groq',
      'Use OpenRouter free models': '/settings/providers?open=openrouter',
      'On-device (beta)': '/settings/on-device',
      'Already have a key for another provider? Pick a model': '/settings/models',
    };
    for (const [name, href] of Object.entries(expected)) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(href);
    }
  });

  it('hides the locked state once a key is set', () => {
    useStore.setState({ apiKeys: { ...emptyApiKeys(), gemini: 'test-key' } });
    renderChat();
    expect(screen.queryByText(/needs a model/)).toBeNull();
    expect(screen.getByPlaceholderText('Type your answer, or ask a question...')).toBeTruthy();
  });

  it('renders the card with its free-options text on its own', () => {
    render(
      <MemoryRouter>
        <NeedsModel task="tailor" feature="Resume generation" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Resume generation needs a model' })).toBeTruthy();
    expect(screen.getByText('Free options: Gemini, Groq, OpenRouter free models, or on-device (beta).')).toBeTruthy();
  });
});
