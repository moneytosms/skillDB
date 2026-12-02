import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore, type MiscItem } from '@/src/store/useStore';
import { EmptyState, EntityCard, Field, addButtonClass, inputClass } from './ExperienceEditor';

const MISC_TYPES = ['Award', 'Certification', 'Volunteer', 'Publication', 'Other'];

export function MiscEditor() {
  const items = useStore((s) => s.profile.miscellaneous);
  const { addMiscItem, updateMiscItem, deleteMiscItem, moveMiscItem } = useStore();
  const [newId, setNewId] = useState<string | null>(null);

  const add = () => {
    addMiscItem({ type: 'Award', title: '', subtitle: '', date: '', description: '' });
    setNewId(useStore.getState().profile.miscellaneous.at(-1)?.id ?? null);
  };

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 && <EmptyState>Nothing here yet. Add awards, certifications, volunteering or publications.</EmptyState>}
      {items.map((item: MiscItem, i) => {
        const set = (patch: Partial<MiscItem>) => updateMiscItem(item.id, patch);
        // Imported items may carry a type outside the list; keep it selectable so it is not lost.
        const types = MISC_TYPES.includes(item.type) || !item.type ? MISC_TYPES : [item.type, ...MISC_TYPES];
        return (
          <EntityCard
            key={item.id}
            noun="item"
            title={item.title || `New ${item.type.toLowerCase() || 'item'}`}
            hasContent={!!(item.title || item.subtitle || item.date || item.description)}
            isFirst={i === 0}
            isLast={i === items.length - 1}
            onMove={(d) => moveMiscItem(item.id, d)}
            onDelete={() => deleteMiscItem(item.id)}
            focus={`miscellaneous/${item.id}`}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Type">
                <select autoFocus={item.id === newId} value={item.type} onChange={(e) => set({ type: e.target.value })} className={inputClass}>
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Title">
                <input value={item.title} onChange={(e) => set({ title: e.target.value })} placeholder="AWS Solutions Architect" className={inputClass} />
              </Field>
              <Field label="Issuer or organisation">
                <input value={item.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="Amazon Web Services" className={inputClass} />
              </Field>
              <Field label="Date (optional)">
                <input type="month" value={item.date} onChange={(e) => set({ date: e.target.value })} className={inputClass} />
              </Field>
            </div>
            <Field label="Description (optional)">
              <textarea rows={2} value={item.description} onChange={(e) => set({ description: e.target.value })} placeholder="One line on why it matters" className={inputClass} />
            </Field>
          </EntityCard>
        );
      })}
      <button type="button" onClick={add} className={addButtonClass}>
        <Plus className="w-4 h-4" /> Add item
      </button>
    </div>
  );
}
