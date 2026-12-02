import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { daysSince, getSetting, isSafari, isStandalone, setSetting, shouldNag } from '../lib/storageGuard';

const ExportDialog = lazy(() => import('./ExportDialog').then((m) => ({ default: m.ExportDialog })));

export function StorageGuardBanner() {
  const hasVault = useStore((s) => s.profile.experience.length + s.profile.projects.length > 0);
  const [loaded, setLoaded] = useState(false);
  const [safariDismissed, setSafariDismissed] = useState(false);
  const [lastExportAt, setLastExportAt] = useState<string | undefined>(undefined);
  const [nagDays, setNagDays] = useState(14);
  const [snoozed, setSnoozed] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const load = async () => {
    const [dismissed, last, days] = await Promise.all([
      getSetting('safariPromptDismissed', false),
      getSetting<string | undefined>('lastExportAt', undefined),
      getSetting('backupNagDays', 14),
    ]);
    setSafariDismissed(dismissed);
    setLastExportAt(last);
    setNagDays(days);
    setLoaded(true);
  };

  useEffect(() => {
    void load();
  }, []);

  const showSafariCard = loaded && isSafari() && !isStandalone() && !safariDismissed;
  const showNagCard = loaded && !showSafariCard && !snoozed && hasVault && shouldNag(lastExportAt, nagDays);

  const dismissSafari = () => {
    setSafariDismissed(true);
    void setSetting('safariPromptDismissed', true);
  };

  const closeExport = () => {
    setShowExport(false);
    void load();
  };

  if (showSafariCard) {
    return (
      <aside
        aria-label="Keep your data safe"
        className="fixed bottom-24 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-30 bg-popover text-popover-foreground border border-border rounded-xl shadow-lg p-4"
      >
        <h2 className="text-sm font-semibold mb-1">Keep your data safe on Safari</h2>
        <p className="text-sm text-muted-foreground mb-2">
          Safari deletes site data after 7 days without a visit. Add skillDB to your Dock or Home Screen to keep it.
        </p>
        <ul className="text-sm text-muted-foreground list-disc pl-5 mb-3 space-y-1">
          <li>macOS: File &gt; Add to Dock.</li>
          <li>iPhone/iPad: Share &gt; Add to Home Screen.</li>
        </ul>
        <div className="flex justify-end">
          <button onClick={dismissSafari} className="px-3 py-1.5 rounded-md text-sm font-medium bg-secondary border border-border shadow-sm hover:bg-accent">
            Dismiss
          </button>
        </div>
      </aside>
    );
  }

  if (!showNagCard) return null;

  const days = daysSince(lastExportAt);

  return (
    <>
      <aside
        aria-label="Backup reminder"
        className="fixed bottom-24 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-30 bg-popover text-popover-foreground border border-border rounded-xl shadow-lg p-4"
      >
        <h2 className="text-sm font-semibold mb-1">Back up your vault</h2>
        <p className="text-sm text-muted-foreground mb-3">
          {days === null ? 'You have not backed up yet.' : `Last backup ${days} ${days === 1 ? 'day' : 'days'} ago.`}
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setSnoozed(true)} className="px-3 py-1.5 rounded-md text-sm font-medium bg-secondary border border-border shadow-sm hover:bg-accent">
            Remind me later
          </button>
          <button onClick={() => setShowExport(true)} className="px-3 py-1.5 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90">
            Export now
          </button>
        </div>
      </aside>
      {showExport && (
        <Suspense fallback={null}>
          <ExportDialog onClose={closeExport} />
        </Suspense>
      )}
    </>
  );
}
