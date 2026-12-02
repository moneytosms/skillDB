import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore, type Education } from '@/src/store/useStore';
import { EmptyState, EntityCard, Field, addButtonClass, inputClass } from './ExperienceEditor';

export function EducationEditor() {
  const education = useStore((s) => s.profile.education);
  const { addEducation, updateEducation, deleteEducation, moveEducation } = useStore();
  const [newId, setNewId] = useState<string | null>(null);

  const add = () => {
    addEducation({ institution: '', degree: '', startDate: '', endDate: '', current: false, cgpa: '', percentage: '' });
    setNewId(useStore.getState().profile.education.at(-1)?.id ?? null);
  };

  return (
    <div className="flex flex-col gap-4">
      {education.length === 0 && <EmptyState>No education yet. Add your highest degree first.</EmptyState>}
      {education.map((edu: Education, i) => {
        const set = (patch: Partial<Education>) => updateEducation(edu.id, patch);
        return (
          <EntityCard
            key={edu.id}
            noun="education"
            title={[edu.degree, edu.institution].filter(Boolean).join(', ') || 'New education'}
            hasContent={!!(edu.institution || edu.degree || edu.startDate || edu.cgpa || edu.percentage)}
            isFirst={i === 0}
            isLast={i === education.length - 1}
            onMove={(d) => moveEducation(edu.id, d)}
            onDelete={() => deleteEducation(edu.id)}
            focus={`education/${edu.id}`}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Institution">
                <input autoFocus={edu.id === newId} value={edu.institution} onChange={(e) => set({ institution: e.target.value })} placeholder="State University" className={inputClass} />
              </Field>
              <Field label="Degree">
                <input value={edu.degree} onChange={(e) => set({ degree: e.target.value })} placeholder="B.Tech in Computer Science" className={inputClass} />
              </Field>
              <Field label="Start">
                <input type="month" value={edu.startDate} onChange={(e) => set({ startDate: e.target.value })} className={inputClass} />
              </Field>
              <Field label="End">
                <input
                  type="month"
                  value={edu.current ? '' : edu.endDate}
                  disabled={edu.current}
                  onChange={(e) => set({ endDate: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="CGPA (optional)">
                <input value={edu.cgpa ?? ''} onChange={(e) => set({ cgpa: e.target.value })} placeholder="e.g. 3.8/4.0" className={inputClass} />
              </Field>
              <Field label="Percentage (optional)">
                <input value={edu.percentage ?? ''} onChange={(e) => set({ percentage: e.target.value })} placeholder="e.g. 92%" className={inputClass} />
              </Field>
            </div>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={edu.current} onChange={(e) => set({ current: e.target.checked })} />
              Present (still studying)
            </label>
          </EntityCard>
        );
      })}
      <button type="button" onClick={add} className={addButtonClass}>
        <Plus className="w-4 h-4" /> Add education
      </button>
    </div>
  );
}
