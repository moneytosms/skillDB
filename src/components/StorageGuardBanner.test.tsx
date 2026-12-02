import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageGuardBanner } from './StorageGuardBanner';
import { getSetting, isSafari } from '../lib/storageGuard';

vi.mock('../lib/storageGuard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/storageGuard')>()),
  isSafari: vi.fn(),
  isStandalone: vi.fn(() => false),
  getSetting: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSetting).mockImplementation(async (_key, fallback) => fallback);
});
afterEach(cleanup);

describe('StorageGuardBanner', () => {
  it('anchors the Safari card to the top so it clears the chat send button', async () => {
    vi.mocked(isSafari).mockReturnValue(true);
    render(<StorageGuardBanner />);

    const card = await screen.findByRole('complementary', { name: 'Keep your data safe' });
    expect(card.className).toContain('top-16');
    expect(card.className).toContain('md:top-4');
    expect(card.className).not.toContain('bottom-24');
  });
});
