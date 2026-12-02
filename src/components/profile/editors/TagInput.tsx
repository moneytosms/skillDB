import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useStore } from '@/src/store/useStore';

/** Every skill item and project technology in the profile, deduplicated, for autocomplete. */
function useTagSuggestions(): string[] {
  const skills = useStore((s) => s.profile.skills);
  const projects = useStore((s) => s.profile.projects);
  return useMemo(() => {
    const all = [...skills.flatMap((s) => s.items), ...projects.flatMap((p) => p.technologies)];
    return [...new Set(all.map((t) => t.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [skills, projects]);
}

type TagInputProps = {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  label: string;
};

export function TagInput({ value, onChange, placeholder, label }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const suggestions = useTagSuggestions();

  const add = (raw: string) => {
    const tags = raw.split(',').map((t) => t.trim()).filter(Boolean);
    const next = [...value];
    for (const t of tags) if (!next.some((v) => v.toLowerCase() === t.toLowerCase())) next.push(t);
    if (next.length !== value.length) onChange(next);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (draft.trim()) add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((tag, i) => (
        <span key={`${tag}-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary border border-border text-xs">
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
      <input
        aria-label={label}
        list={listId}
        value={draft}
        onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={onKeyDown}
        onBlur={() => draft.trim() && add(draft)}
        placeholder={placeholder}
        className="flex-1 min-w-32 px-2 py-1 text-xs"
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !value.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
