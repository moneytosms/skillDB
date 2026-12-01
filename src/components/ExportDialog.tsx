import { useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useStore } from '../store/useStore';
import { buildExport, DEFAULT_GROUPS, type ExportGroup } from '../lib/exportData';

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
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-gray-800 rounded-xl p-6 shadow-lg max-w-md w-full"
      >
        <h2 id="export-dialog-title" className="text-lg font-semibold mb-2 dark:text-gray-100">
          Export data
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Choose what to include in the file.</p>

        <div className="space-y-3 mb-4">
          {GROUP_OPTIONS.map(option => (
            <label key={option.id} className="flex items-center gap-3 text-sm font-medium cursor-pointer dark:text-gray-100">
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
          <div className="flex gap-2 items-start bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 rounded-lg p-3 mb-4 text-sm">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <p>API keys will be saved in plain text. Anyone with this file can use them.</p>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-md text-sm font-medium bg-gray-100 dark:bg-gray-800 text-black dark:text-white hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-black dark:bg-white text-white dark:text-black hover:bg-gray-800 dark:hover:bg-gray-200 transition-colors"
          >
            <Download size={16} /> Export JSON
          </button>
        </div>
      </div>
    </div>
  );
}
