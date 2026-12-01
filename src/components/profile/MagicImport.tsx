import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore, type ProfileData } from '../../store/useStore';
import { normalizeProfile } from '../../lib/profile';
import { ImportReview } from '../ImportReview';
import { extractProfileFromText, useAI, aiErrorMessage } from '../../lib/ai';
import { NeedsModel, useHasModel } from '../NeedsModel';
import { Sparkles, Loader2, UploadCloud, FileText, Square } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export function MagicImport() {
  const location = useLocation();
  const [text, setText] = useState<string>(() => (location.state as { resumeText?: string } | null)?.resumeText ?? ''); // from the omnibox
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [extracted, setExtracted] = useState<ProfileData | null>(null);
  const { applyImportResult, profile } = useStore();
  const { run, stop, running } = useAI();
  const hasModel = useHasModel('extract');

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let extractedText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const annotations = await page.getAnnotations();
          const links = annotations.filter((a: any) => a.subtype === 'Link' && !!a.url);

          const strings = content.items.map((item: any) => {
            if (!item.transform || item.transform.length < 6) return item.str;
            const tx = item.transform[4];
            const ty = item.transform[5];
            for (const link of links) {
              if (!link.rect || link.rect.length < 4) continue;
              const [x1, y1, x2, y2] = link.rect;
              if (tx >= x1 - 5 && tx <= x2 + 5 && ty >= y1 - 5 && ty <= y2 + 5) {
                return link.url;
              }
            }
            return item.str;
          });

          const deduplicated = [];
          for (const str of strings) {
            if (str && str.startsWith('http') && deduplicated.length > 0 && deduplicated[deduplicated.length - 1] === str) {
              continue;
            }
            deduplicated.push(str);
          }

          extractedText += deduplicated.join(' ') + '\\n';
        }
        setText(extractedText);
      } else {
        const fileText = await file.text();
        setText(fileText);
      }
    } catch (err: any) {
      setError('Failed to extract text from file: ' + err.message);
    } finally {
      setLoading(false);
    }
    
    event.target.value = '';
  };

  const handleExtract = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const data = await run((signal) => extractProfileFromText(text, profile, signal));
      if (!data) return;
      setExtracted(normalizeProfile(data));
    } catch (err: any) {
      setError(aiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const applyExtracted = (next: ProfileData) => {
    applyImportResult(next);
    setExtracted(null);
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
          Upload your Resume PDF or LinkedIn Profile PDF, or simply paste the text below. 
          We'll use AI to parse it and populate your vault automatically.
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
            <span className="font-medium text-muted-foreground">
              Drop resume PDF, or click to browse
            </span>
          </span>
          <input type="file" accept=".pdf,.txt" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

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

      {!hasModel ? (
        <NeedsModel feature="Magic Import" />
      ) : (
      <div className="flex gap-2">
        <button
          onClick={handleExtract}
          disabled={loading || !text.trim()}
          className="flex-1 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors shadow-lg shadow-primary/20"
        >
            {loading ? (
            <><Loader2 className="animate-spin" size={18} /> Processing...</>
          ) : (
            <>Extract & Merge Profile</>
          )}
        </button>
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
      )}

      {extracted && (
        <ImportReview current={profile} incoming={extracted} defaultMode="merge" onApply={applyExtracted} onCancel={() => setExtracted(null)} />
      )}
    </div>
  );
}
