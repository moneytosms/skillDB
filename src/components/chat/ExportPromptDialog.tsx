import { useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/src/components/ui/dialog';
import { estimateTokens } from './PromptBar';

type ExportPromptDialogProps = {
  open: boolean;
  onClose: () => void;
  promptText: string;
  transcriptText: string;
  filenameBase?: string;
};

type Tab = 'prompt' | 'transcript';

const TABS: { id: Tab; label: string }[] = [
  { id: 'prompt', label: 'Prompt' },
  { id: 'transcript', label: 'Transcript' },
];

const buttonClass =
  'px-3 py-2 rounded-md text-sm font-medium bg-secondary text-secondary-foreground border border-border hover:bg-accent disabled:opacity-50';

export function ExportPromptDialog({ open, onClose, promptText, transcriptText, filenameBase = 'coach' }: ExportPromptDialogProps) {
  const [tab, setTab] = useState<Tab>('prompt');
  const text = tab === 'prompt' ? promptText : transcriptText;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied');
    } catch {
      toast.error('Copy failed');
    }
  };

  const download = () => {
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameBase}-${tab}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Export for another model</DialogTitle>
          <DialogDescription>Paste this into ChatGPT, Claude, Gemini or any chat model.</DialogDescription>
        </DialogHeader>

        <div role="tablist" className="flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium border border-border transition-colors ${
                tab === t.id ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-accent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted p-3 font-mono text-xs">
          {text}
        </pre>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">~{estimateTokens(text.length)} tokens</span>
          <div className="flex gap-2">
            <button onClick={copy} className={buttonClass}>
              Copy
            </button>
            <button onClick={download} className={buttonClass}>
              Download .md
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
