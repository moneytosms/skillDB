import React, { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore, type ProfileData } from '../../store/useStore';
import { normalizeProfile } from '../../lib/profile';
import { ImportReview } from '../ImportReview';
import { AtsView } from '../parse/AtsView';
import { extractProfileFromText, useAI, aiErrorMessage } from '../../lib/ai';
import { parseResumeFile, parseText, type ParsedResume, type ParseProgress } from '../../lib/parse';
import { useHasModel } from '../NeedsModel';
import { Sparkles, Loader2, UploadCloud, FileText, Square } from 'lucide-react';

const ACCEPT = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp';

type Incoming = { profile: ProfileData; parsed: ParsedResume | null };

function progressLabel(progress: ParseProgress | null): string {
  if (progress?.stage === 'ocr') {
    const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return `Reading scanned page ${progress.done} of ${progress.total} (${pct}%)`;
  }
  if (progress?.stage === 'extract') return 'Finding fields';
  return 'Reading file';
}

export function MagicImport() {
  const location = useLocation();
  const [text, setText] = useState<string>(() => (location.state as { resumeText?: string } | null)?.resumeText ?? ''); // from the omnibox
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const { applyImportResult, profile } = useStore();
  const { run, stop, running } = useAI();
  const hasModel = useHasModel('extract');

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setReading(true);
    setProgress(null);
    setError(null);
    setSuccess(false);
    setIncoming(null);

    try {
      const parsed = await parseResumeFile(file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (controller.signal.aborted) return;
      setText(parsed.lines.map((l) => l.text).join('\n'));
      setIncoming({ profile: parsed.profile, parsed });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(`Could not read this file. ${err instanceof Error ? err.message : ''}`.trim());
    } finally {
      abortRef.current = null;
      setReading(false);
      setProgress(null);
    }
  };

  const cancelRead = () => abortRef.current?.abort();

  const handleReadText = () => {
    if (!text.trim()) return;
    setError(null);
    setSuccess(false);
    const parsed = parseText(text);
    setIncoming({ profile: parsed.profile, parsed });
  };

  const handleExtract = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const data = await run((signal) => extractProfileFromText(text, profile, signal));
      if (!data) return;
      setIncoming({ profile: normalizeProfile(data), parsed: null });
    } catch (err: any) {
      setError(aiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const applyExtracted = (next: ProfileData) => {
    applyImportResult(next);
    setIncoming(null);
    setSuccess(true);
    setText(''); // clear text after successful import
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-xl font-bold flex items-center gap-2 mb-2">
          <Sparkles className="text-muted-foreground" size={20} /> Magic Import
        </h2>
        <p className="text-sm text-muted-foreground">
          Upload a PDF, DOCX, text or image of your resume. It is read on this device, and you review every change before it is saved.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/30 text-destructive rounded-md mb-4 text-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-muted border border-border text-foreground rounded-md mb-4 text-sm font-medium">
          Imported into your profile. A snapshot was saved first; restore it from Settings if needed.
        </div>
      )}

      <div className="mb-6">
        <label className="flex items-center justify-center w-full h-32 px-4 transition bg-card border-2 border-input border-dashed rounded-xl appearance-none cursor-pointer hover:border-ring focus:outline-none hover:bg-muted">
          <span className="flex items-center space-x-2">
            <UploadCloud className="w-6 h-6 text-muted-foreground" />
            <span className="font-medium text-muted-foreground">Drop a resume file, or click to browse</span>
          </span>
          <input type="file" accept={ACCEPT} className="hidden" disabled={reading} onChange={handleFileUpload} />
        </label>
      </div>

      {reading && (
        <div className="mb-6" role="status" aria-live="polite">
          <div className="flex items-center justify-between gap-3 mb-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <Loader2 className="animate-spin" size={16} /> {progressLabel(progress)}
            </span>
            <button
              type="button"
              onClick={cancelRead}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent"
            >
              Cancel
            </button>
          </div>
          {progress?.stage === 'ocr' && (
            <div className="h-2 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full bg-primary transition-[width]"
                style={{
                  width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {incoming?.parsed && (
        <AtsView parsed={incoming.parsed} onChange={(parsed) => setIncoming({ profile: parsed.profile, parsed })} />
      )}

      {incoming && (
        <ImportReview current={profile} incoming={incoming.profile} defaultMode="merge" onApply={applyExtracted} onCancel={() => setIncoming(null)} />
      )}

      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <FileText size={16} className="text-muted-foreground" />
          <span className="text-sm font-medium">Or paste text</span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste resume content or LinkedIn experience here..."
          className="w-full h-48 p-4 bg-background border border-input rounded-xl focus-visible:ring-2 focus-visible:ring-ring/20 focus:outline-none resize-none font-mono text-sm placeholder:text-muted-foreground"
        ></textarea>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleReadText}
          disabled={loading || reading || !text.trim()}
          className="flex-1 py-3 bg-secondary text-secondary-foreground border border-border rounded-xl font-medium hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
        >
          Read pasted text
        </button>
        {hasModel && (
          <button
            onClick={handleExtract}
            disabled={loading || reading || !text.trim()}
            className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors shadow-lg shadow-primary/20"
          >
            {loading ? (
              <>
                <Loader2 className="animate-spin" size={18} /> Processing...
              </>
            ) : (
              <>Extract with AI</>
            )}
          </button>
        )}
        {running && (
          <button
            type="button"
            onClick={stop}
            className="px-4 py-3 bg-secondary text-secondary-foreground border border-border rounded-xl font-medium hover:bg-accent flex items-center justify-center gap-2 transition-colors"
          >
            <Square size={16} /> Stop
          </button>
        )}
      </div>
      {!hasModel && <p className="mt-2 text-sm text-muted-foreground">Add a model in Settings to extract with AI.</p>}
    </div>
  );
}
