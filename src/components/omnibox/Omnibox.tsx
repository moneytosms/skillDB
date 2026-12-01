import { useState } from 'react';
import { ArrowRight, ClipboardPaste } from 'lucide-react';
import type { Classified } from '../../lib/classify';
import { useOmniboxActions } from './useOmniboxActions';

export const DETECTED_LABEL: Record<Classified['kind'], string> = {
  'job-description': 'job description',
  'resume-file': 'skillDB or JSON Resume file',
  resume: 'resume text',
  'github-repo': 'GitHub repository',
  'job-url': 'job posting link',
  url: 'link',
  bullet: 'resume bullet',
  unknown: 'nothing yet',
};

// Paste or drop anything on Home: a job description, a bullet, a GitHub link, a backup file.
export function Omnibox() {
  const [text, setText] = useState('');
  const [dragging, setDragging] = useState(false);
  const { detected, actions } = useOmniboxActions(text, () => setText(''));

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && /\.(json|txt|md)$/i.test(file.name)) setText(await file.text());
    else if (file) setText('');
    else setText(e.dataTransfer.getData('text/plain'));
  };

  return (
    <section aria-labelledby="omnibox-h" className="bg-card border border-border rounded-xl shadow-sm p-5">
      <h2 id="omnibox-h" className="font-semibold flex items-center gap-2 mb-1"><ClipboardPaste size={18} className="text-muted-foreground" /> Paste or drop anything</h2>
      <p className="text-sm text-muted-foreground mb-3">A job description, a resume bullet, a GitHub repo link or a backup file. skillDB works out what it is and offers the next step.</p>
      <textarea
        aria-label="Paste or drop content"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        rows={3}
        placeholder="Paste here, or drop a .json, .txt or .md file"
        className={`w-full px-3 py-2 text-sm resize-y ${dragging ? 'outline outline-2 outline-ring' : ''}`}
      />
      {text.trim() && (
        <div className="mt-3" aria-live="polite">
          <p className="text-xs text-muted-foreground mb-2">Detected: {DETECTED_LABEL[detected.kind]}</p>
          {actions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing to do with this yet. Try a full job description, one bullet, or a link.</p>
          ) : (
            <div className="grid gap-2">
              {actions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={a.disabled}
                  onClick={() => void a.run()}
                  className="text-left flex items-center gap-3 px-3 py-2 rounded-lg bg-secondary border border-border hover:bg-accent disabled:opacity-50 disabled:pointer-events-none"
                >
                  <span className="flex-1">
                    <span className="block text-sm font-medium">{a.label}</span>
                    {a.hint && <span className="block text-xs text-muted-foreground">{a.hint}</span>}
                  </span>
                  <ArrowRight size={16} className="text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
