import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useStore } from '../../store/useStore';
import { PROMPTS, promptDef, type PromptDef } from '../../lib/ai/prompts';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SectionHeader } from './SectionHeader';

const SAVE_DELAY = 400;
const secondaryButton = 'bg-secondary border border-border px-3 py-1.5 rounded-md hover:bg-accent text-sm font-medium shadow-sm disabled:opacity-50';

/** Writes one override; undefined or a value equal to the default removes it. */
function writeOverride(id: string, value: string | undefined) {
  const { preferences, updatePreferences } = useStore.getState();
  const next = { ...(preferences.prompts ?? {}) };
  if (value === undefined || value === promptDef(id).default) delete next[id];
  else next[id] = value;
  updatePreferences({ prompts: next });
}

function PromptEditor({ def }: { def: PromptDef }) {
  const override = useStore((s) => s.preferences.prompts?.[def.id]);
  const [value, setValue] = useState(override ?? def.default);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) writeOverride(def.id, pending.current);
    pending.current = null;
  };

  // Follow outside changes (reset all, undo) unless an edit is waiting to save.
  useEffect(() => {
    if (!timer.current) setValue(override ?? def.default);
  }, [override, def.default]);

  // Save a pending edit when the editor unmounts (leaving the page).
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

  const change = (next: string) => {
    setValue(next);
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
  };

  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    const previous = useStore.getState().preferences.prompts?.[def.id];
    writeOverride(def.id, undefined);
    setValue(def.default);
    toast.success(`${def.label} reset to default.`, {
      action: { label: 'Undo', onClick: () => writeOverride(def.id, previous) },
    });
  };

  const fieldId = `prompt-${def.id}`;
  const modified = override !== undefined;

  return (
    <div className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0 border-b border-border last:border-0">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <label htmlFor={fieldId} className="font-medium text-sm">{def.label}</label>
            {modified && <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground">Modified</span>}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{def.description}</p>
        </div>
        <button type="button" onClick={reset} disabled={!modified} className={`${secondaryButton} shrink-0`}>
          Reset to default
        </button>
      </div>
      <textarea
        id={fieldId}
        rows={8}
        value={value}
        onChange={(e) => change(e.target.value)}
        onBlur={flush}
        spellCheck={false}
        className="w-full px-3 py-2 text-sm font-mono"
      />
    </div>
  );
}

function PromptGroup({ id, title, help, prompts }: { id: string; title: string; help: string; prompts: PromptDef[] }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="font-medium mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-3">{help}</p>
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        {prompts.map((def) => (
          <PromptEditor key={def.id} def={def} />
        ))}
      </div>
    </section>
  );
}

export default function Prompts() {
  const hasOverrides = useStore((s) => Object.keys(s.preferences.prompts ?? {}).length > 0);
  const [confirmReset, setConfirmReset] = useState(false);

  const resetAll = () => {
    useStore.getState().updatePreferences({ prompts: {} });
    setConfirmReset(false);
    toast.success('All prompts reset to default.');
  };

  return (
    <>
      <SectionHeader title="Prompts" description="View, edit and reset the instructions skillDB gives the AI for each task. Changes save as you type." />

      <div className="grid gap-8">
        <PromptGroup
          id="coach-prompts-h"
          title="Coach presets"
          help="System prompts for Coach threads. New threads start from these."
          prompts={PROMPTS.filter((p) => p.group === 'coach')}
        />
        <PromptGroup
          id="task-prompts-h"
          title="AI tasks"
          help="System prompts for extraction, tailoring, rewrites and reviews. Job and profile data are added to each request separately."
          prompts={PROMPTS.filter((p) => p.group === 'task')}
        />
        <div className="flex justify-end">
          <button type="button" onClick={() => setConfirmReset(true)} disabled={!hasOverrides} className={secondaryButton}>
            Reset all
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all prompts?"
        message="Every edited prompt goes back to its default. This cannot be undone."
        confirmLabel="Reset all"
        destructive
        onConfirm={resetAll}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}
