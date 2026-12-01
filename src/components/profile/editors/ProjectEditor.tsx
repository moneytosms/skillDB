import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore, type Project } from '@/src/store/useStore';
import { TagInput } from './TagInput';
import { EmptyState, EntityCard, Field, addButtonClass, inputClass } from './ExperienceEditor';

export function ProjectEditor() {
  const projects = useStore((s) => s.profile.projects);
  const { addProject, updateProject, deleteProject, moveProject } = useStore();
  const [newId, setNewId] = useState<string | null>(null);

  const add = () => {
    addProject({ name: '', description: '', technologies: [], link: '' });
    setNewId(useStore.getState().profile.projects.at(-1)?.id ?? null);
  };

  return (
    <div className="flex flex-col gap-4">
      {projects.length === 0 && <EmptyState>No projects yet. Add one you can talk about for five minutes.</EmptyState>}
      {projects.map((proj: Project, i) => {
        const set = (patch: Partial<Project>) => updateProject(proj.id, patch);
        return (
          <EntityCard
            key={proj.id}
            noun="project"
            title={proj.name || 'New project'}
            hasContent={!!(proj.name || proj.description || proj.link || proj.technologies.length)}
            isFirst={i === 0}
            isLast={i === projects.length - 1}
            onMove={(d) => moveProject(proj.id, d)}
            onDelete={() => deleteProject(proj.id)}
            focus={`projects/${proj.id}`}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name">
                <input autoFocus={proj.id === newId} value={proj.name} onChange={(e) => set({ name: e.target.value })} placeholder="Realtime chat server" className={inputClass} />
              </Field>
              <Field label="Link">
                <input type="url" value={proj.link ?? ''} onChange={(e) => set({ link: e.target.value })} placeholder="https://github.com/you/project" className={inputClass} />
              </Field>
            </div>
            <Field label="Description">
              <textarea
                rows={3}
                value={proj.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder="What it does, how you built it, and one number that shows it worked"
                className={inputClass}
              />
            </Field>
            <Field label="Technologies">
              <TagInput label="Add a technology" value={proj.technologies} onChange={(technologies) => set({ technologies })} placeholder="React, Postgres... press Enter" />
            </Field>
          </EntityCard>
        );
      })}
      <button type="button" onClick={add} className={addButtonClass}>
        <Plus className="w-4 h-4" /> Add project
      </button>
    </div>
  );
}
