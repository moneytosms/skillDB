import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { ApiKeys, ProfileData } from '../store/useStore';
import { maskApiKeys } from '../lib/exportData';
import {
  applyImport,
  defaultDecisions,
  diffProfiles,
  fieldChanges,
  SECTIONS,
  type DiffItem,
  type DiffStatus,
  type ImportDecisions,
  type ImportMode,
  type SectionKey,
} from '../lib/importDiff';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

const SECTION_LABELS: Record<SectionKey, string> = {
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  miscellaneous: 'Other',
};

const STATUS_LABELS: Record<DiffStatus, string> = { new: 'New', changed: 'Changed', same: 'Same' };

const FIELD_LABELS: Record<string, string> = {
  fullName: 'Full name',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  startDate: 'Start date',
  endDate: 'End date',
};

const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field.charAt(0).toUpperCase() + field.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();

const itemLabel = (section: SectionKey, item: any): string => {
  const join = (parts: unknown[], sep: string) => parts.filter((p) => typeof p === 'string' && p.trim()).join(sep);
  const label =
    section === 'experience'
      ? join([item.role, item.company], ' at ')
      : section === 'projects'
        ? join([item.name], '')
        : section === 'education'
          ? join([item.degree, item.institution], ', ')
          : section === 'skills'
            ? join([item.category], '')
            : join([item.type, item.title], ': ');
  return label || 'Untitled item';
};

const secondaryButton = 'bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm disabled:opacity-50';
const primaryButton =
  'flex items-center justify-center gap-2 bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:bg-primary/90 text-sm font-medium shadow-sm disabled:opacity-50';

function SideBySide({ rows }: { rows: { field: string; current: string; incoming: string }[] }) {
  return (
    <div className="grid gap-2 mt-2">
      {rows.map((row) => (
        <div key={row.field} className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">{fieldLabel(row.field)}</span>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md border border-border bg-muted/40 px-2 py-1.5 whitespace-pre-wrap break-words">
              <span className="block text-muted-foreground mb-0.5">Current</span>
              {row.current || <span className="text-muted-foreground">Empty</span>}
            </div>
            <div className="rounded-md border border-border px-2 py-1.5 whitespace-pre-wrap break-words">
              <span className="block text-muted-foreground mb-0.5">Incoming</span>
              {row.incoming || <span className="text-muted-foreground">Empty</span>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export type ImportReviewProps = {
  current: ProfileData;
  incoming: ProfileData;
  /** Keys found in the file; listed masked and only imported when the user opts in. */
  apiKeys?: ApiKeys;
  /** Other data in the file (resumes, preferences), described in one line. */
  extrasNote?: string;
  defaultMode?: ImportMode;
  onApply: (profile: ProfileData, importKeys: boolean) => void | Promise<void>;
  onCancel: () => void;
};

/** Shows what an import would change and lets the user pick items, then merge or replace. */
export function ImportReview({ current, incoming, apiKeys, extrasNote, defaultMode = 'merge', onApply, onCancel }: ImportReviewProps) {
  const diff = useMemo(() => diffProfiles(current, incoming), [current, incoming]);
  const [decisions, setDecisions] = useState<ImportDecisions>(() => defaultDecisions(diff));
  const [mode, setMode] = useState<ImportMode>(defaultMode);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [importKeys, setImportKeys] = useState(false);
  const [busy, setBusy] = useState(false);

  const masked = apiKeys ? maskApiKeys(apiKeys) : [];
  const merging = mode === 'merge';
  const toggle = (id: string) => setDecisions((d) => ({ ...d, [id]: !d[id] }));

  const apply = async () => {
    setBusy(true);
    try {
      await onApply(applyImport(current, incoming, diff, decisions, mode), importKeys && masked.length > 0);
    } finally {
      setBusy(false);
    }
  };

  const counts = (items: DiffItem<unknown>[]) => {
    const n = (s: DiffStatus) => items.filter((i) => i.status === s).length;
    return `${n('new')} new, ${n('changed')} changed, ${n('same')} same`;
  };

  const sameCount = SECTIONS.reduce((n, s) => n + diff.sections[s].filter((i) => i.status === 'same').length, 0);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onCancel()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review import</DialogTitle>
          <DialogDescription>Choose what to bring in. A snapshot of your vault is saved before anything changes.</DialogDescription>
        </DialogHeader>

        <fieldset className="grid gap-2 text-sm">
          <legend className="font-medium mb-1">Mode</legend>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="import-mode" checked={merging} onChange={() => setMode('merge')} className="mt-0.5" />
            <span>
              <span className="font-medium">Merge</span>
              <span className="text-muted-foreground"> adds the checked items and keeps everything else.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="import-mode" checked={!merging} onChange={() => setMode('replace')} className="mt-0.5" />
            <span>
              <span className="font-medium">Replace everything</span>
              <span className="text-muted-foreground"> swaps your whole profile for the one in the file.</span>
            </span>
          </label>
        </fieldset>

        {!merging && <p className="text-sm text-muted-foreground">Replace ignores the checkboxes below. Items not in the file are removed from your profile.</p>}

        <div className="grid gap-4">
          {diff.personalInfo.length > 0 && (
            <section aria-label="Personal info" className="grid gap-2">
              <h4 className="text-sm font-medium">Personal info <span className="text-muted-foreground font-normal">{diff.personalInfo.length} changed</span></h4>
              <ul className="grid gap-2">
                {diff.personalInfo.map((change) => (
                  <li key={change.id} className="border border-border rounded-lg px-3 py-2 text-sm">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={!!decisions[change.id]} disabled={!merging} onChange={() => toggle(change.id)} />
                      <span className="font-medium">{fieldLabel(change.field)}</span>
                      <span className="ml-auto text-xs text-muted-foreground">Changed</span>
                    </label>
                    <SideBySide rows={[{ field: change.field, current: change.current, incoming: change.incoming }]} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {SECTIONS.map((section) => {
            const items = diff.sections[section] as DiffItem<any>[];
            if (items.length === 0) return null;
            const visible = items.filter((i) => showUnchanged || i.status !== 'same');
            return (
              <section key={section} aria-label={SECTION_LABELS[section]} className="grid gap-2">
                <h4 className="text-sm font-medium">
                  {SECTION_LABELS[section]} <span className="text-muted-foreground font-normal">{counts(items)}</span>
                </h4>
                {visible.length > 0 && (
                  <ul className="grid gap-2">
                    {visible.map((item) => (
                      <li key={item.id} className="border border-border rounded-lg px-3 py-2 text-sm">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!decisions[item.id]}
                            disabled={!merging || item.status === 'same'}
                            onChange={() => toggle(item.id)}
                          />
                          <span className="font-medium min-w-0 truncate">{itemLabel(section, item.incoming)}</span>
                          <span className="ml-auto text-xs text-muted-foreground shrink-0">{STATUS_LABELS[item.status]}</span>
                        </label>
                        {item.status === 'changed' && item.current && <SideBySide rows={fieldChanges(item.current, item.incoming)} />}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}

          {sameCount > 0 && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={showUnchanged} onChange={(e) => setShowUnchanged(e.target.checked)} />
              Show unchanged ({sameCount})
            </label>
          )}

          {extrasNote && <p className="text-sm text-muted-foreground">{extrasNote}</p>}

          {masked.length > 0 && (
            <section aria-label="API keys" className="grid gap-2">
              <h4 className="text-sm font-medium">API keys in the file</h4>
              <ul className="grid gap-2 max-h-48 overflow-y-auto">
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
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={importKeys} onChange={(e) => setImportKeys(e.target.checked)} />
                Import keys (replaces the keys saved in this browser)
              </label>
            </section>
          )}
        </div>

        <DialogFooter>
          <button type="button" onClick={onCancel} disabled={busy} className={secondaryButton}>Cancel</button>
          <button type="button" onClick={apply} disabled={busy} className={primaryButton}>
            {busy && <Loader2 size={16} className="animate-spin" />} Apply
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
