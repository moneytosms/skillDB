import { useEffect, useRef } from 'react';
import { basicSetup, EditorView } from 'codemirror';
import { Annotation } from '@codemirror/state';
import { lintGutter, setDiagnostics } from '@codemirror/lint';
import type { Diagnostic } from '@/src/lib/render/core';
import { toCmDiagnostics } from '@/src/lib/render/cmDiagnostics';

const external = Annotation.define<boolean>();

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--card)', color: 'var(--card-foreground)', fontSize: '13px' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)' },
  '.cm-gutters': { backgroundColor: 'var(--muted)', color: 'var(--muted-foreground)', border: 'none' },
});

export default function PowerEditor({
  value,
  onChange,
  diagnostics,
}: {
  value: string;
  onChange: (v: string) => void;
  diagnostics: Diagnostic[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        basicSetup,
        lintGutter(),
        theme,
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !u.transactions.some((t) => t.annotation(external))) {
            onChangeRef.current(u.state.doc.toString());
          }
        }),
      ],
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value }, annotations: external.of(true) });
  }, [value]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch(setDiagnostics(v.state, toCmDiagnostics(v.state.doc, diagnostics)));
  }, [diagnostics, value]);

  return (
    <div ref={host} aria-label="Typst source editor" className="h-full min-h-[400px] border border-border rounded-xl overflow-hidden" />
  );
}
