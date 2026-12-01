import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useStore, type Experience } from '@/src/store/useStore';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { BulletList } from './BulletList';

export const inputClass = 'w-full px-3 py-2 text-sm';
export const addButtonClass =
  'self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90';

export function Field({ label, children, className = '', focus }: { label: string; children: ReactNode; className?: string; focus?: string }) {
  return (
    <label data-focus={focus} className={`flex flex-col gap-1 ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

type EntityCardProps = {
  title: string;
  /** used in aria-labels and the delete dialog, e.g. "experience" */
  noun: string;
  hasContent: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
  /** data-focus target for ATS Fix links, e.g. experience/<id> */
  focus?: string;
  children: ReactNode;
};

/** Card shell shared by the entity editors: title, reorder, and delete (confirmed only when there is content). */
export function EntityCard({ title, noun, hasContent, isFirst, isLast, onMove, onDelete, focus, children }: EntityCardProps) {
  const [confirming, setConfirming] = useState(false);
  const iconButton = 'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-40 disabled:pointer-events-none';
  return (
    <div data-focus={focus} className="bg-card border border-border rounded-xl shadow-sm p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold truncate">{title}</h3>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={`Move ${noun} up`} disabled={isFirst} onClick={() => onMove('up')} className={iconButton}>
            <ChevronUp className="w-4 h-4" />
          </button>
          <button type="button" aria-label={`Move ${noun} down`} disabled={isLast} onClick={() => onMove('down')} className={iconButton}>
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${noun}`}
            onClick={() => (hasContent ? setConfirming(true) : onDelete())}
            className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-accent"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      {children}
      <ConfirmDialog
        open={confirming}
        title={`Delete this ${noun}?`}
        message={`"${title}" and everything in it will be removed from your vault.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setConfirming(false);
          onDelete();
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground border border-dashed border-border rounded-xl p-6 text-center">{children}</p>;
}

export function ExperienceEditor() {
  const experience = useStore((s) => s.profile.experience);
  const { addExperience, updateExperience, deleteExperience, moveExperience } = useStore();
  const [newId, setNewId] = useState<string | null>(null);

  const add = () => {
    addExperience({ company: '', role: '', startDate: '', endDate: '', current: false, bullets: [] });
    setNewId(useStore.getState().profile.experience.at(-1)?.id ?? null);
  };

  return (
    <div className="flex flex-col gap-4">
      {experience.length === 0 && <EmptyState>No roles yet. Add your most recent job first.</EmptyState>}
      {experience.map((exp: Experience, i) => {
        const set = (patch: Partial<Experience>) => updateExperience(exp.id, patch);
        return (
          <EntityCard
            key={exp.id}
            noun="experience"
            title={[exp.role, exp.company].filter(Boolean).join(' at ') || 'New role'}
            hasContent={!!(exp.company || exp.role || exp.startDate || exp.bullets.some((b) => b.text.trim()))}
            isFirst={i === 0}
            isLast={i === experience.length - 1}
            onMove={(d) => moveExperience(exp.id, d)}
            onDelete={() => deleteExperience(exp.id)}
            focus={`experience/${exp.id}`}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Company">
                <input autoFocus={exp.id === newId} value={exp.company} onChange={(e) => set({ company: e.target.value })} placeholder="Acme Corp" className={inputClass} />
              </Field>
              <Field label="Role">
                <input value={exp.role} onChange={(e) => set({ role: e.target.value })} placeholder="Backend Engineer" className={inputClass} />
              </Field>
              <Field label="Start">
                <input type="month" value={exp.startDate} onChange={(e) => set({ startDate: e.target.value })} className={inputClass} />
              </Field>
              <Field label="End">
                <input
                  type="month"
                  value={exp.current ? '' : exp.endDate}
                  disabled={exp.current}
                  onChange={(e) => set({ endDate: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={exp.current} onChange={(e) => set({ current: e.target.checked })} />
              Present (I still work here)
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Bullets: one achievement each, with a number where you can</span>
              <BulletList expId={exp.id} bullets={exp.bullets} onChange={(bullets) => set({ bullets })} context={{ role: exp.role, company: exp.company }} />
            </div>
          </EntityCard>
        );
      })}
      <button type="button" onClick={add} className={addButtonClass}>
        <Plus className="w-4 h-4" /> Add experience
      </button>
    </div>
  );
}
