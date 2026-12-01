import type { Text } from '@codemirror/state';
import type { Diagnostic as CmDiagnostic } from '@codemirror/lint';
import type { Diagnostic } from './core';

export type { CmDiagnostic };

export function toCmDiagnostics(doc: Text, diags: Diagnostic[]): CmDiagnostic[] {
  return diags.map((d) => {
    const severity = d.severity === 'warning' ? 'warning' : 'error';
    const inDoc = d.line !== null && d.line >= 1 && d.line <= doc.lines;
    const line = doc.line(inDoc ? (d.line as number) : 1);
    return {
      from: line.from,
      to: line.to,
      severity,
      message: inDoc ? d.message : `In template library: ${d.message}`,
    };
  });
}
