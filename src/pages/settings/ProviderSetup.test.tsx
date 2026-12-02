import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderSetup } from './ProviderSetup';
import { probeEndpoint } from '../../lib/ai/providers';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../../store/useStore';

vi.mock('../../lib/ai/providers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/ai/providers')>()),
  probeEndpoint: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES } });
});
afterEach(cleanup);

describe('ProviderSetup connection test', () => {
  it('offers Use this model after a successful test and saves it as the default', async () => {
    vi.mocked(probeEndpoint).mockResolvedValue(['llama3', 'qwen']);
    render(<ProviderSetup id="ollama" />);

    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    const use = await screen.findByRole('button', { name: 'Use this model' });
    expect(screen.getByRole('status').textContent).toContain('2 models available.');

    fireEvent.click(use);
    expect(useStore.getState().preferences.aiProvider).toBe('ollama');
    expect(useStore.getState().preferences.aiModel).toBe('llama3');
    expect(screen.queryByRole('button', { name: 'Use this model' })).toBeNull();
    expect(screen.getByText('Using llama3')).toBeTruthy();
  });

  it('offers no Use this model button when the server lists no models', async () => {
    vi.mocked(probeEndpoint).mockResolvedValue([]);
    render(<ProviderSetup id="ollama" />);

    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('0 models available.'));
    expect(screen.queryByRole('button', { name: 'Use this model' })).toBeNull();
  });
});
