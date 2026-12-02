import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore, type Skill } from '@/src/store/useStore';
import { TagInput } from './TagInput';
import { EmptyState, EntityCard, Field, addButtonClass, inputClass } from './ExperienceEditor';

export function SkillsEditor() {
  const skills = useStore((s) => s.profile.skills);
  const { addSkill, updateSkill, deleteSkill, moveSkill } = useStore();
  const [newId, setNewId] = useState<string | null>(null);

  const add = () => {
    addSkill({ category: '', items: [] });
    setNewId(useStore.getState().profile.skills.at(-1)?.id ?? null);
  };

  return (
    <div data-focus="skills" className="flex flex-col gap-4">
      {skills.length === 0 && <EmptyState>No skill groups yet. Start with Languages, then Frameworks and Tools.</EmptyState>}
      {skills.map((skill: Skill, i) => {
        const set = (patch: Partial<Skill>) => updateSkill(skill.id, patch);
        return (
          <EntityCard
            key={skill.id}
            noun="skill group"
            title={skill.category || 'New skill group'}
            hasContent={!!(skill.category || skill.items.length)}
            isFirst={i === 0}
            isLast={i === skills.length - 1}
            onMove={(d) => moveSkill(skill.id, d)}
            onDelete={() => deleteSkill(skill.id)}
          >
            <Field label="Category">
              <input autoFocus={skill.id === newId} value={skill.category} onChange={(e) => set({ category: e.target.value })} placeholder="Languages" className={inputClass} />
            </Field>
            <Field label="Skills">
              <TagInput label="Add a skill" value={skill.items} onChange={(items) => set({ items })} placeholder="TypeScript, Go... press Enter" />
            </Field>
          </EntityCard>
        );
      })}
      <button type="button" onClick={add} className={addButtonClass}>
        <Plus className="w-4 h-4" /> Add skill group
      </button>
    </div>
  );
}
