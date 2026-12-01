import { useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useStore } from '../store/useStore';
import { buildExport, DEFAULT_GROUPS, type ExportGroup } from '../lib/exportData';
import { recordExport } from '../lib/storageGuard';

type ExportDialogProps = {
  onClose: () => void;
};

const GROUP_OPTIONS: { id: ExportGroup; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'resumes', label: 'Resumes' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'apiKeys', label: 'API keys' },
];

export function ExportDialog({ onClose }: ExportDialogProps) {
  const { profile, resumes, preferences, apiKeys } = useStore();
  const [selected, setSelected] = useState<ExportGroup[]>(DEFAULT_GROUPS);

  const toggle = (group: ExportGroup) => {
    setSelected(prev => (prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]));
  };

  const handleExport = () => {
    const payload = buildExport({ profile, resumes, preferences, apiKeys }, selected);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skilldb-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    void recordExport();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="bg-popover text-popover-foreground border border-border rounded-xl p-6 shadow-lg max-w-md w-full"
      >
        <h2 id="export-dialog-title" className="text-lg font-semibold mb-2">
          Export data
        </h2>
        <p className="text-sm text-muted-foreground mb-4">Choose what to include in the file.</p>

        <div className="space-y-3 mb-4">
          {GROUP_OPTIONS.map(option => (
            <label key={option.id} className="flex items-center gap-3 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={() => toggle(option.id)}
                className="h-4 w-4"
              />
              {option.label}
            </label>
          ))}
        </div>

        {selected.includes('apiKeys') && (
          <div className="flex gap-2 items-start bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <p>API keys will be saved in plain text. Anyone with this file can use them.</p>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download size={16} /> Export JSON
          </button>
        </div>
      </div>
    </div>
  );
}
