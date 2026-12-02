import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelPickerDialog } from './ModelSelector';
import ProvidersKeys from '../pages/settings/ProvidersKeys';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../store/useStore';
import { isTaskEnabled } from '../lib/ondevice/models';

vi.mock('../lib/ondevice/models', async (orig) => ({ ...(await orig<typeof import('../lib/ondevice/models')>()), isTaskEnabled: vi.fn(() => false) }));

beforeAll(() => {
  // cmdk and Radix need these in jsdom.
  Element.prototype.scrollIntoView = () => {};
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ModelPickerDialog on-device group', () => {
  it('shows the on-device model as not enabled when its eval has not passed for the task', () => {
    render(
      <MemoryRouter>
        <ModelPickerDialog open onOpenChange={() => {}} onSelect={() => {}} task="chat" />
      </MemoryRouter>,
    );
    expect(screen.getByText('On-device (Beta)')).toBeTruthy();
    expect(screen.getAllByText('Not enabled: fails the on-device eval for this task')).toHaveLength(2);
  });

  it('shows the note only for models whose eval has not passed for the task', () => {
    vi.mocked(isTaskEnabled).mockImplementation((id, task) => id === 'bonsai-1.7b' && task === 'chat');
    render(
      <MemoryRouter>
        <ModelPickerDialog open onOpenChange={() => {}} onSelect={() => {}} task="chat" />
      </MemoryRouter>,
    );
    // Only gemini-nano is still not enabled for chat.
    expect(screen.getAllByText('Not enabled: fails the on-device eval for this task')).toHaveLength(1);
    vi.mocked(isTaskEnabled).mockReturnValue(false);
  });
});

describe('ProvidersKeys on-device card', () => {
  it('links to the on-device settings and offers no key field for it', () => {
    render(
      <MemoryRouter>
        <ProvidersKeys />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Manage on-device models' }).getAttribute('href')).toBe('/settings/on-device');
    expect(screen.queryByRole('button', { name: 'On-device (Beta)' })).toBeNull();
  });
});
