import { describe, it, expect } from 'vitest';
import { daysSince, getSetting, isSafari, setSetting, shouldNag } from './storageGuard';

describe('isSafari', () => {
  it('detects macOS Safari', () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
    expect(isSafari(ua)).toBe(true);
  });

  it('detects iOS Safari', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
    expect(isSafari(ua)).toBe(true);
  });

  it('rejects desktop Chrome', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
    expect(isSafari(ua)).toBe(false);
  });

  it('rejects iOS Chrome (CriOS)', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1';
    expect(isSafari(ua)).toBe(false);
  });
});

describe('daysSince', () => {
  const now = new Date('2026-06-30T12:00:00.000Z');

  it('returns null when no date is stored', () => {
    expect(daysSince(undefined, now)).toBeNull();
  });

  it('returns whole days elapsed', () => {
    expect(daysSince('2026-06-27T12:00:00.000Z', now)).toBe(3);
  });

  it('returns null for an invalid date', () => {
    expect(daysSince('not a date', now)).toBeNull();
  });
});

describe('shouldNag', () => {
  const now = new Date('2026-06-30T12:00:00.000Z');

  it('nags when the vault was never exported', () => {
    expect(shouldNag(undefined, 14, now)).toBe(true);
  });

  it('does not nag within the configured window', () => {
    expect(shouldNag('2026-06-27T12:00:00.000Z', 14, now)).toBe(false);
  });

  it('nags once the configured window has passed', () => {
    expect(shouldNag('2026-06-10T12:00:00.000Z', 14, now)).toBe(true);
  });

  it('never nags when the interval is set to Never (0)', () => {
    expect(shouldNag(undefined, 0, now)).toBe(false);
  });
});

describe('settings', () => {
  it('round-trips a value through the settings table', async () => {
    await setSetting('testKey', { count: 3 });
    expect(await getSetting('testKey', null)).toEqual({ count: 3 });
  });

  it('returns the fallback for a missing key', async () => {
    expect(await getSetting('missingKey', 14)).toBe(14);
  });
});
