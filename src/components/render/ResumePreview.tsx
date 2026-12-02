import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { renderSvg, RenderError } from '../../lib/render';
import type { Diagnostic } from '../../lib/render/core';
import type { RenderOptions } from '../../lib/render/options';

type Props = { source: string; data: unknown; options: RenderOptions; onDiagnostics?: (d: Diagnostic[]) => void };

const DEBOUNCE_MS = 250;

// Live Typst preview: debounced compile in the worker, shown as an SVG image (no script, no DOM injection).
export function ResumePreview({ source, data, options, onDiagnostics }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const { svg } = await renderSvg(source, data, options);
        if (cancelled) return;
        setUrl(URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
        setError(null);
        onDiagnostics?.([]);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        onDiagnostics?.(e instanceof RenderError ? e.diagnostics : []);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [source, data, options, onDiagnostics]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <div className="max-w-[850px] mx-auto">
      {error && (
        <div role="alert" className="mb-3 bg-card border border-destructive/50 rounded-lg p-3 text-sm whitespace-pre-wrap font-mono">
          {error}
        </div>
      )}
      {url ? (
        <img
          src={url}
          alt="Resume preview"
          className={`w-full bg-white shadow-xl border border-border transition-opacity ${busy ? 'opacity-70' : ''}`}
        />
      ) : (
        !error && (
          <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Loading the PDF engine (first time only)
          </div>
        )
      )}
    </div>
  );
}
