import { describe, expect, it } from 'vitest';
import { classifyError, isRotatable } from './errors';

const withStatus = (statusCode: number, message = 'failed') => Object.assign(new Error(message), { statusCode });

describe('classifyError', () => {
  it('maps 429 to rate_limit', () => {
    expect(classifyError(withStatus(429))).toBe('rate_limit');
  });

  it('maps 402 to quota', () => {
    expect(classifyError(withStatus(402))).toBe('quota');
  });

  it('maps quota, credit and billing messages to quota', () => {
    expect(classifyError(new Error('You exceeded your current quota'))).toBe('quota');
    expect(classifyError(new Error('Your credit balance is too low'))).toBe('quota');
    expect(classifyError(new Error('Check your billing details'))).toBe('quota');
  });

  it('maps 401 and 403 to auth', () => {
    expect(classifyError(withStatus(401))).toBe('auth');
    expect(classifyError(withStatus(403))).toBe('auth');
  });

  it('reads a plain status field too', () => {
    expect(classifyError(Object.assign(new Error('x'), { status: 401 }))).toBe('auth');
  });

  it('maps AbortError to aborted', () => {
    expect(classifyError(new DOMException('The operation was aborted.', 'AbortError'))).toBe('aborted');
  });

  it('maps a fetch TypeError to network', () => {
    expect(classifyError(new TypeError('Failed to fetch'))).toBe('network');
  });

  it('unwraps a retry error to its last attempt', () => {
    const retry = Object.assign(new Error('Failed after 3 attempts'), { lastError: withStatus(429) });
    expect(classifyError(retry)).toBe('rate_limit');
  });

  it('falls back to the cause', () => {
    const wrapped = new Error('wrapped', { cause: withStatus(401) });
    expect(classifyError(wrapped)).toBe('auth');
  });

  it('returns unknown for anything else', () => {
    expect(classifyError(new Error('boom'))).toBe('unknown');
    expect(classifyError(withStatus(500))).toBe('unknown');
    expect(classifyError(new TypeError('x is not a function'))).toBe('unknown');
    expect(classifyError(undefined)).toBe('unknown');
  });
});

describe('isRotatable', () => {
  it('rotates on rate_limit, quota and auth only', () => {
    expect(isRotatable('rate_limit')).toBe(true);
    expect(isRotatable('quota')).toBe(true);
    expect(isRotatable('auth')).toBe(true);
    expect(isRotatable('network')).toBe(false);
    expect(isRotatable('aborted')).toBe(false);
    expect(isRotatable('unknown')).toBe(false);
  });
});
