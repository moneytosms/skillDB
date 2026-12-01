import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/src/components/ui/dialog';
import { NAV_ITEMS } from '@/src/lib/nav';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const ROWS: [string[], string][] = [
  [[isMac ? '⌘' : 'Ctrl', 'K'], 'Open command palette'],
  [['?'], 'Show this sheet'],
  ...NAV_ITEMS.map(({ label, key }): [string[], string] => [['G', key.toUpperCase()], `Go to ${label}`]),
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Shortcuts work anywhere except while typing in a field.</DialogDescription>
        </DialogHeader>
        <ShortcutList />
      </DialogContent>
    </Dialog>
  );
}

export function ShortcutList() {
  return (
    <dl className="grid gap-2 text-sm">
      {ROWS.map(([keys, label]) => (
        <div key={label} className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="flex gap-1">
            {keys.map((k) => (
              <kbd key={k} className="min-w-6 rounded-md border border-border bg-secondary px-1.5 py-0.5 text-center font-mono text-xs shadow-sm">
                {k}
              </kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
