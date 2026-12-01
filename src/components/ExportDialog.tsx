import { useState } from 'react';
import { AlertTriangle, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useStore } from '../store/useStore';
import { buildExport, DEFAULT_GROUPS, encryptApiKeys, type ExportGroup } from '../lib/exportData';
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

const MIN_PASSPHRASE = 8;

export function ExportDialog({ onClose }: ExportDialogProps) {
  const { profile, resumes, preferences, apiKeys, vault } = useStore();
  const [selected, setSelected] = useState<ExportGroup[]>(DEFAULT_GROUPS);
  const [encryptKeys, setEncryptKeys] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const keysLocked = !!vault.meta && !vault.unlocked;

  const toggle = (group: ExportGroup) => {
    if (group === 'apiKeys') setEncryptKeys(false);
    setSelected(prev => (prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]));
  };

  const toggleEncrypted = () => {
    setSelected(prev => prev.filter(g => g !== 'apiKeys'));
    setEncryptKeys(on => !on);
  };

  const passphraseError = !encryptKeys
    ? ''
    : passphrase.length < MIN_PASSPHRASE
      ? `Use at least ${MIN_PASSPHRASE} characters.`
      : passphrase !== confirm
        ? 'The passphrases do not match.'
        : '';

  const handleExport = async () => {
    if (passphraseError) return;
    let encrypted;
    if (encryptKeys) {
      setBusy(true);
      try {
        encrypted = await encryptApiKeys(apiKeys, passphrase);
      } catch {
        setBusy(false);
        toast.error('Could not encrypt the keys.');
        return;
      }
    }
    const payload = buildExport({ profile, resumes, preferences, apiKeys }, selected, new Date(), encrypted);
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
                disabled={option.id === 'apiKeys' && keysLocked}
                className="h-4 w-4"
              />
              {option.label}
            </label>
          ))}
          <label className="flex items-center gap-3 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={encryptKeys}
              onChange={toggleEncrypted}
              disabled={keysLocked}
              className="h-4 w-4"
            />
            API keys, encrypted with a passphrase
          </label>
          {keysLocked && <p className="text-sm text-muted-foreground">Unlock the vault to export API keys.</p>}
        </div>

        {encryptKeys && (
          <div className="grid gap-3 mb-4 text-sm">
            <p className="text-muted-foreground">
              You will need this passphrase to import the keys. It is separate from your vault passphrase and cannot be recovered.
            </p>
            <label className="grid gap-1">
              <span className="font-medium">Passphrase</span>
              <input type="password" value={passphrase} onChange={e => setPassphrase(e.target.value)} autoComplete="new-password" className="w-full px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="font-medium">Confirm passphrase</span>
              <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" className="w-full px-3 py-2 text-sm" />
            </label>
            {passphrase && passphraseError && <p className="text-destructive">{passphraseError}</p>}
          </div>
        )}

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
            disabled={!!passphraseError || busy}
            className="flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Export JSON
          </button>
        </div>
      </div>
    </div>
  );
}
