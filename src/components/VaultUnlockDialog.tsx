import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { settleUnlockPrompt, useStore } from '../store/useStore';
import { WrongPassphraseError } from '../lib/vault';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

/** Asks for the vault passphrase when an AI call needs the keys. Mounted once in AppLayout. */
export function VaultUnlockDialog() {
  const open = useStore((s) => s.unlockPromptOpen);
  const unlockVault = useStore((s) => s.unlockVault);
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPassphrase('');
    setError('');
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase || busy) return;
    setBusy(true);
    setError('');
    try {
      await unlockVault(passphrase);
      settleUnlockPrompt(true);
    } catch (err) {
      setError(err instanceof WrongPassphraseError ? 'Wrong passphrase. Try again.' : 'Could not unlock the vault.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && settleUnlockPrompt(false)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Unlock API keys</DialogTitle>
            <DialogDescription>
              Your API keys are locked with a passphrase. Enter it to use AI features until you reload or lock the vault.
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Passphrase</span>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              autoComplete="current-password"
              autoFocus
              className="w-full px-3 py-2 text-sm"
            />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <button
              type="button"
              onClick={() => settleUnlockPrompt(false)}
              disabled={busy}
              className="px-4 py-2 rounded-md text-sm font-medium bg-muted text-foreground hover:bg-accent transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!passphrase || busy}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {busy && <Loader2 size={16} className="animate-spin" />} Unlock
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
