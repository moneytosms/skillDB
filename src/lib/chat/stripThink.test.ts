import { describe, expect, it } from 'vitest';
import { stripThink } from './stripThink';

describe('stripThink', () => {
  it('removes a closed think block', () => {
    expect(stripThink('<think>plan the answer</think>Answer')).toBe('Answer');
  });

  it('removes multiple think blocks, including multiline ones', () => {
    expect(stripThink('<think>one</think>A<think>\ntwo\n</think>B')).toBe('AB');
  });

  it('removes an unclosed trailing think block', () => {
    expect(stripThink('Partial answer<think>still reasoning')).toBe('Partial answer');
  });

  it('removes everything up to a leading orphan closer', () => {
    expect(stripThink('reasoning without opener</think>\nAnswer')).toBe('Answer');
  });

  it('leaves text without tags unchanged', () => {
    expect(stripThink('Just an answer')).toBe('Just an answer');
  });

  it('removes a think block in the middle of an answer', () => {
    expect(stripThink('Start <think>hidden</think>end')).toBe('Start end');
  });

  it('matches tags case-insensitively', () => {
    expect(stripThink('<THINK>x</Think>Answer')).toBe('Answer');
  });

  it('returns an empty string when only reasoning is present', () => {
    expect(stripThink('<think>only reasoning')).toBe('');
  });
});
