import { Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { toCmDiagnostics } from './cmDiagnostics';

const doc = Text.of(['#set page()', '#let x = 1', 'hello']);

describe('toCmDiagnostics', () => {
  it('maps a valid line to the full line range', () => {
    const [d] = toCmDiagnostics(doc, [{ message: 'bad', severity: 'error', line: 2 }]);
    expect(d).toEqual({ from: doc.line(2).from, to: doc.line(2).to, severity: 'error', message: 'bad' });
  });

  it('attaches a null line to line 1 with a prefix', () => {
    const [d] = toCmDiagnostics(doc, [{ message: 'lib broke', severity: 'error', line: null }]);
    expect(d.from).toBe(0);
    expect(d.to).toBe(doc.line(1).to);
    expect(d.message).toBe('In template library: lib broke');
  });

  it('attaches an out-of-range line to line 1 with a prefix', () => {
    const [d] = toCmDiagnostics(doc, [{ message: 'far', severity: 'error', line: 99 }]);
    expect(d.from).toBe(0);
    expect(d.message).toBe('In template library: far');
  });

  it('keeps warnings and maps unknown severities to error', () => {
    const out = toCmDiagnostics(doc, [
      { message: 'w', severity: 'warning', line: 3 },
      { message: 'x', severity: 'hint', line: 3 },
    ]);
    expect(out.map((d) => d.severity)).toEqual(['warning', 'error']);
  });
});
