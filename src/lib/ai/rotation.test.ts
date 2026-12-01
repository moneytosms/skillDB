import { describe, expect, it, vi } from 'vitest';
import { executeWithRotation, orderKeys, parseKeys } from './rotation';

const keys = [
  { id: 'a', name: 'A', key: 'ka' },
  { id: 'b', name: 'B', key: 'kb', enabled: false },
  { id: 'c', name: 'C', key: 'kc' },
];
const err = (statusCode: number) => Object.assign(new Error('x'), { statusCode });

describe('parseKeys', () => {
  it('drops disabled and blank keys, keeps order', () => {
    expect(parseKeys([...keys, { id: 'd', name: 'D', key: '  ' }]).map((k) => k.id)).toEqual(['a', 'c']);
  });
});

describe('executeWithRotation', () => {
  it('falls through in priority order on rotatable errors', async () => {
    const op = vi.fn().mockRejectedValueOnce(err(429)).mockResolvedValueOnce('ok');
    expect(await executeWithRotation('p1', keys, op)).toBe('ok');
    expect(op.mock.calls).toEqual([['ka', 'a'], ['kc', 'c']]);
  });

  it('stops on a non-rotatable error', async () => {
    const op = vi.fn().mockRejectedValue(err(500));
    await expect(executeWithRotation('p2', keys, op)).rejects.toThrow('x');
    expect(op).toHaveBeenCalledTimes(1);
  });

  it('throws the last error when every key is exhausted', async () => {
    const op = vi.fn().mockRejectedValueOnce(err(429)).mockRejectedValueOnce(err(402));
    await expect(executeWithRotation('p3', keys, op)).rejects.toMatchObject({ statusCode: 402 });
  });

  it('round-robin starts at the next key each call', () => {
    const refs = parseKeys(keys);
    expect(orderKeys('rr', refs, 'round-robin').map((k) => k.id)).toEqual(['a', 'c']);
    expect(orderKeys('rr', refs, 'round-robin').map((k) => k.id)).toEqual(['c', 'a']);
    expect(orderKeys('rr', refs, 'round-robin').map((k) => k.id)).toEqual(['a', 'c']);
    expect(orderKeys('rr', refs).map((k) => k.id)).toEqual(['a', 'c']);
  });
});
