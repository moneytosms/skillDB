import { useEffect, useState } from 'react';
import { AlertTriangle, Download, HardDrive, Loader2, Lock, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ensureVaultUnlocked, useStore, type ApiKeys } from '../../store/useStore';
import { decryptApiKeys, maskApiKeys, parseImport, type ImportPayload } from '../../lib/exportData';
import { WrongPassphraseError } from '../../lib/vault';
import {
  chooseBackupFolder,
  getSetting,
  runAutoBackup,
  setSetting,
  supportsFolderBackup,
  type BackupFolder,
} from '../../lib/storageGuard';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ExportDialog } from '../../components/ExportDialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { SectionHeader } from './SectionHeader';

const formatBytes = (n: number) =>
  n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(1)} GB`;

const NAG_OPTIONS = [
  { value: 7, label: '7 days' },
  { value: 14, label: '14 days' },
  { value: 30, label: '30 days' },
  { value: 0, label: 'Never' },
];

function BackupSchedule() {
  const folderSupported = supportsFolderBackup();
  const [nagDays, setNagDays] = useState(14);
  const [lastExportAt, setLastExportAt] = useState<string | undefined>(undefined);
  const [folder, setFolder] = useState<BackupFolder | undefined>(undefined);
  const [lastAutoBackupAt, setLastAutoBackupAt] = useState<string | undefined>(undefined);

  const refresh = async () => {
    const [days, last, dir, auto] = await Promise.all([
      getSetting('backupNagDays', 14),
      getSetting<string | undefined>('lastExportAt', undefined),
      getSetting<BackupFolder | undefined>('backupDir', undefined),
      getSetting<string | undefined>('lastAutoBackupAt', undefined),
    ]);
    setNagDays(days);
    setLastExportAt(last);
    setFolder(dir);
    setLastAutoBackupAt(auto);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const changeNagDays = (value: number) => {
    setNagDays(value);
    void setSetting('backupNagDays', value);
  };

  const backUpNow = async () => {
    const ok = await runAutoBackup();
    await refresh();
    if (ok) toast.success('Backup saved to the folder.');
    else toast.error('Could not write to the folder. Choose it again.');
  };

  const chooseFolder = async () => {
    try {
      const handle = await chooseBackupFolder();
      if (!handle) return;
      await refresh();
      await backUpNow();
    } catch {
      toast.error('Could not open the folder picker.');
    }
  };

  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm flex flex-col gap-4 mb-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <label htmlFor="backup-nag-days" className="font-medium">Remind me to back up every</label>
        <select
          id="backup-nag-days"
          value={nagDays}
          onChange={(e) => changeNagDays(Number(e.target.value))}
          className="px-3 py-2 text-sm"
        >
          {NAG_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
      <p className="text-sm text-muted-foreground">
        Last export: {lastExportAt ? new Date(lastExportAt).toLocaleString() : 'Never'}
      </p>

      {folderSupported && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
          <div className="text-sm">
            <p className="font-medium">Automatic folder backup</p>
            <p className="text-muted-foreground">
              {folder ? `Folder: ${folder.name}` : 'No folder chosen. Pick a folder to save a backup automatically once a day.'}
            </p>
            {lastAutoBackupAt && (
              <p className="text-muted-foreground">Last folder backup: {new Date(lastAutoBackupAt).toLocaleString()}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={chooseFolder} className="bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm">
              Choose folder
            </button>
            {folder && (
              <button onClick={backUpNow} className="bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm">
                Back up now
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StorageUsage() {
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    navigator.storage?.estimate?.().then(setEstimate).catch(() => {});
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {});
  }, []);

  const requestPersist = async () => {
    const ok = await navigator.storage.persist();
    setPersisted(ok);
    if (ok) toast.success('Storage is now persistent.');
    else toast.error('The browser declined. Data may be cleared if the device runs low on space.');
  };

  if (!estimate?.quota) return <p className="text-sm text-muted-foreground">Storage usage is not available in this browser.</p>;
  const used = estimate.usage ?? 0;
  const pct = Math.max(1, Math.round((used / estimate.quota) * 100));
  return (
    <div className="grid gap-3">
      <div className="flex justify-between text-sm">
        <span className="font-medium">{formatBytes(used)} used</span>
        <span className="text-muted-foreground">of {formatBytes(estimate.quota)} available</span>
      </div>
      <div className="h-2 rounded-full bg-muted border border-border overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used">
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {persisted ? 'Persistent: the browser will not clear this data on its own.' : 'Best effort: the browser may clear this data when space runs low.'}
        </span>
        {persisted === false && navigator.storage?.persist && (
          <button onClick={requestPersist} className="bg-secondary border border-border rounded-md px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-accent shrink-0">
            Make persistent
          </button>
        )}
      </div>
    </div>
  );
}

const MIN_PASSPHRASE = 8;
const inputClass = 'w-full px-3 py-2 text-sm';
const secondaryButton = 'bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm disabled:opacity-50';
const primaryButton =
  'flex items-center justify-center gap-2 bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:bg-primary/90 text-sm font-medium shadow-sm disabled:opacity-50';

const passphraseError = (err: unknown) => (err instanceof WrongPassphraseError ? 'Wrong passphrase. Try again.' : 'Something went wrong. Try again.');

type VaultMode = 'idle' | 'enable' | 'change' | 'disable';

function VaultLock() {
  const vault = useStore((s) => s.vault);
  const { enableVault, lockVault, changeVaultPassphrase, disableVault } = useStore.getState();
  const [mode, setMode] = useState<VaultMode>('idle');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const enabled = !!vault.meta;
  const needsNew = mode === 'enable' || mode === 'change';
  const needsCurrent = mode === 'change' || mode === 'disable';
  const validation = needsNew
    ? next.length < MIN_PASSPHRASE
      ? `Use at least ${MIN_PASSPHRASE} characters.`
      : next !== confirm
        ? 'The passphrases do not match.'
        : ''
    : '';
  const canSubmit = !busy && !validation && (!needsCurrent || current.length > 0);

  const open = (m: VaultMode) => {
    setMode(m);
    setCurrent('');
    setNext('');
    setConfirm('');
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'enable') {
        await enableVault(next);
        toast.success('Vault lock is on. Your API keys are encrypted.');
      } else if (mode === 'change') {
        await changeVaultPassphrase(current, next);
        toast.success('Passphrase changed.');
      } else if (mode === 'disable') {
        await disableVault(current);
        toast.success('Vault lock is off.');
      }
      open('idle');
    } catch (err) {
      setError(passphraseError(err));
    } finally {
      setBusy(false);
    }
  };

  const lockNow = async () => {
    await lockVault();
    toast.success('Vault locked.');
  };

  return (
    <section aria-labelledby="vault-h" className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col gap-4">
      <div>
        <h3 id="vault-h" className="font-medium flex items-center gap-2"><Lock size={18} className="text-muted-foreground" /> Vault lock</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Encrypts your API keys in this browser with a passphrase. You enter it once per session before using AI features. Turning it on encrypts the keys you already have.
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          This protects keys at rest only. It does not protect against malicious browser extensions or scripts injected into the page (XSS). A forgotten passphrase cannot be recovered: you would have to enter your keys again.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <span className="font-medium">
          Status: {!enabled ? 'Off' : vault.unlocked ? 'On, unlocked for this session' : 'On, locked'}
        </span>
        {mode === 'idle' && (
          <div className="flex flex-wrap items-center gap-2">
            {!enabled && <button onClick={() => open('enable')} className={secondaryButton}>Turn on</button>}
            {enabled && vault.unlocked && <button onClick={lockNow} className={secondaryButton}>Lock now</button>}
            {enabled && !vault.unlocked && <button onClick={() => void ensureVaultUnlocked()} className={secondaryButton}>Unlock</button>}
            {enabled && <button onClick={() => open('change')} className={secondaryButton}>Change passphrase</button>}
            {enabled && <button onClick={() => open('disable')} className={secondaryButton}>Turn off</button>}
          </div>
        )}
      </div>

      {mode !== 'idle' && (
        <form onSubmit={submit} className="grid gap-3 border-t border-border pt-4">
          {needsCurrent && (
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Current passphrase</span>
              <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" className={inputClass} />
            </label>
          )}
          {needsNew && (
            <>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">New passphrase</span>
                <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">Confirm passphrase</span>
                <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" className={inputClass} />
              </label>
              {next.length > 0 && validation && <p className="text-sm text-muted-foreground">{validation}</p>}
            </>
          )}
          {mode === 'disable' && <p className="text-sm text-muted-foreground">Your API keys will be stored without encryption again.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => open('idle')} disabled={busy} className={secondaryButton}>Cancel</button>
            <button type="submit" disabled={!canSubmit} className={primaryButton}>
              {busy && <Loader2 size={16} className="animate-spin" />}
              {mode === 'enable' ? 'Turn on' : mode === 'change' ? 'Change passphrase' : 'Turn off'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

type KeyImportStep = { payload: ImportPayload; stage: 'passphrase' } | { payload: ImportPayload; stage: 'review'; keys: ApiKeys };

/** Decrypts the keys in an export, shows them masked, and lets the user import or skip them. */
function KeyImportDialog({ step, onStep, onDone }: { step: KeyImportStep | null; onStep: (s: KeyImportStep) => void; onDone: (payload: ImportPayload) => void }) {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPassphrase('');
    setError('');
  }, [step?.payload]);

  if (!step) return null;
  const { apiKeysEncrypted, apiKeys: _plain, ...rest } = step.payload;

  const skip = () => onDone(rest);

  const decrypt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase || busy || !apiKeysEncrypted) return;
    setBusy(true);
    setError('');
    try {
      const keys = await decryptApiKeys(apiKeysEncrypted, passphrase);
      onStep({ payload: step.payload, stage: 'review', keys });
    } catch (err) {
      setError(err instanceof WrongPassphraseError ? 'Wrong passphrase. Try again, or skip the keys and import the rest.' : 'Could not read the encrypted keys. Skip them to import the rest.');
    } finally {
      setBusy(false);
    }
  };

  const importKeys = async () => {
    if (step.stage !== 'review') return;
    if (!(await ensureVaultUnlocked())) {
      setError('Unlock the vault to import keys, or skip them.');
      return;
    }
    onDone({ ...rest, apiKeys: step.keys });
  };

  const masked = step.stage === 'review' ? maskApiKeys(step.keys) : [];

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && skip()}>
      <DialogContent className="sm:max-w-md">
        {step.stage === 'passphrase' ? (
          <form onSubmit={decrypt} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Encrypted API keys</DialogTitle>
              <DialogDescription>This export contains API keys encrypted with a passphrase. Enter it to review them, or skip the keys.</DialogDescription>
            </DialogHeader>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Export passphrase</span>
              <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="off" autoFocus className={inputClass} />
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <button type="button" onClick={skip} disabled={busy} className={secondaryButton}>Skip keys</button>
              <button type="submit" disabled={!passphrase || busy} className={primaryButton}>
                {busy && <Loader2 size={16} className="animate-spin" />} Decrypt
              </button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Import these API keys?</DialogTitle>
              <DialogDescription>Importing replaces the API keys saved in this browser.</DialogDescription>
            </DialogHeader>
            {masked.length === 0 ? (
              <p className="text-sm text-muted-foreground">The export contains no API keys.</p>
            ) : (
              <ul className="grid gap-2 max-h-64 overflow-y-auto">
                {masked.map((k, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 border border-border rounded-lg px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{k.provider}</span>
                      <span className="text-muted-foreground"> {k.label}</span>
                    </span>
                    <span className="font-mono text-muted-foreground shrink-0">ending in {k.last4}</span>
                  </li>
                ))}
              </ul>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <button type="button" onClick={skip} className={secondaryButton}>Skip keys</button>
              <button type="button" onClick={importKeys} disabled={masked.length === 0} className={primaryButton}>Import keys</button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function DataPrivacy() {
  const { importData, resetStore, backups } = useStore();
  const [showExport, setShowExport] = useState(false);
  const [pendingImport, setPendingImport] = useState<ImportPayload | null>(null);
  const [keyImport, setKeyImport] = useState<KeyImportStep | null>(null);
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        const payload = parseImport(json);
        if (payload.apiKeysEncrypted) setKeyImport({ payload, stage: 'passphrase' });
        else setPendingImport(payload);
      } catch (err) {
        toast.error('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    importData(pendingImport);
    setPendingImport(null);
    toast.success('Data imported successfully!');
  };

  const handleReset = () => {
    resetStore();
    setConfirmReset(false);
    toast.success('All data has been reset.');
  };

  return (
    <>
      <SectionHeader title="Data & Privacy" description="Everything is stored in this browser. Back it up, move it to another device, or wipe it." />

      <div className="grid gap-8">
        <section aria-labelledby="storage-h" className="bg-card border border-border rounded-xl p-6 shadow-sm">
          <h3 id="storage-h" className="font-medium mb-4 flex items-center gap-2"><HardDrive size={18} className="text-muted-foreground" /> Storage</h3>
          <StorageUsage />
        </section>

        <VaultLock />

        <section aria-labelledby="transfer-h">
          <h3 id="transfer-h" className="font-medium mb-3">Export and import</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">Download your vault, resumes and preferences as a JSON file. API keys are left out unless you choose them.</p>
              <button onClick={() => setShowExport(true)} className="mt-auto flex items-center justify-center gap-2 bg-secondary border border-border px-4 py-2 rounded-md hover:bg-accent text-sm font-medium shadow-sm">
                <Download size={16} /> Export data
              </button>
            </div>
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">Restore from a skillDB export. You will be asked before anything is overwritten.</p>
              <label className="mt-auto flex items-center justify-center gap-2 bg-secondary border border-border px-4 py-2 rounded-md hover:bg-accent text-sm font-medium shadow-sm cursor-pointer focus-within:ring-2 focus-within:ring-ring">
                <Upload size={16} /> Import data
                <input type="file" accept=".json" className="sr-only" onChange={handleImport} />
              </label>
            </div>
          </div>
        </section>

        <section aria-labelledby="backups-h">
          <h3 id="backups-h" className="font-medium mb-1">Backups</h3>
          <p className="text-sm text-muted-foreground mb-3">A snapshot of your vault is saved before every Magic Import. The last 10 are kept.</p>
        <BackupSchedule />
        <div className="bg-card border border-border rounded-xl p-4 shadow-sm flex flex-col items-start gap-2">
          {!(backups?.length > 0) ? (
            <p className="text-sm text-muted-foreground p-2">No backups yet. One is created automatically the first time you use Magic Import.</p>
          ) : (
             <div className="w-full flex flex-col gap-2">
                {backups?.map(backup => (
                   <div key={backup.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border border-border rounded-lg gap-3">
                      <div>
                        <p className="text-sm font-medium">Vault snapshot</p>
                        <p className="text-xs text-muted-foreground">{new Date(backup.timestamp).toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                         <button
                           className="text-xs bg-muted hover:bg-accent px-3 py-1.5 rounded-md transition-colors font-medium"
                           onClick={() => setPendingRestoreId(backup.id)}
                         >
                           Restore
                         </button>
                         <button
                           className="text-xs text-destructive hover:bg-destructive/10 px-3 py-1.5 rounded-md transition-colors"
                           onClick={() => {
                              useStore.getState().deleteBackup(backup.id)
                           }}
                         >
                           Delete
                         </button>
                      </div>
                   </div>
                ))}
             </div>
          )}
        </div>
        </section>

        <section aria-labelledby="danger-h" className="bg-destructive/10 border border-destructive/30 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 id="danger-h" className="font-medium text-destructive">Delete all data</h3>
            <p className="text-sm text-muted-foreground mt-1">Removes your vault, resumes, settings, API keys and backups from this browser. This cannot be undone.</p>
          </div>
          <button onClick={() => setConfirmReset(true)} className="flex items-center gap-2 bg-destructive text-destructive-foreground px-4 py-2 rounded-md hover:bg-destructive/90 shrink-0 text-sm font-medium">
            <AlertTriangle size={16} /> Delete everything
          </button>
        </section>
      </div>

      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}

      <KeyImportDialog
        step={keyImport}
        onStep={setKeyImport}
        onDone={(payload) => {
          setKeyImport(null);
          setPendingImport(payload);
        }}
      />

      <ConfirmDialog
        open={pendingImport !== null}
        title="Overwrite your data?"
        message="Importing will replace your current data. This cannot be undone."
        confirmLabel="Overwrite"
        destructive
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />

      <ConfirmDialog
        open={pendingRestoreId !== null}
        title="Restore this backup?"
        message="Your current profile will be overwritten."
        confirmLabel="Restore"
        destructive
        onConfirm={() => {
          if (pendingRestoreId) {
            useStore.getState().restoreBackup(pendingRestoreId);
            toast.success('Backup restored!');
          }
          setPendingRestoreId(null);
        }}
        onCancel={() => setPendingRestoreId(null)}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Delete all data?"
        message="This deletes your profile, resumes, API keys, and backups. This action cannot be undone."
        confirmLabel="Delete everything"
        confirmWord="RESET"
        destructive
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}
