import { FOCUSES, INTENSITIES, STYLES, type CoachSettings, type Focus, type Intensity, type QuestionStyle } from '../../lib/chat/coachMode';
import type { Project } from '../../store/useStore';
import { cn } from '../../lib/utils';

type CoachSettingsBarProps = {
  settings: CoachSettings;
  onChange: (s: CoachSettings) => void;
  projects: Project[];
  defend: boolean;
};

const segmentClass = (selected: boolean) =>
  cn(
    'px-3 py-1.5 text-xs rounded-lg border border-border transition-colors',
    selected ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-accent',
  );

const chipClass = segmentClass;

export function CoachSettingsBar({ settings, onChange, projects, defend }: CoachSettingsBarProps) {
  const setIntensity = (intensity: Intensity) => onChange({ ...settings, intensity });
  const setStyle = (style: QuestionStyle) => onChange({ ...settings, style });
  const toggleFocus = (focus: Focus) => {
    const next = settings.focus.includes(focus) ? settings.focus.filter((f) => f !== focus) : [...settings.focus, focus];
    onChange({ ...settings, focus: next });
  };
  const setProject = (value: string) => onChange({ ...settings, projectId: value || undefined });

  return (
    <div className="bg-card md:border-x border-b border-border px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
      <div role="radiogroup" aria-label="Intensity" className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground mr-1">Intensity</span>
        {INTENSITIES.map((i) => {
          const selected = settings.intensity === i.id;
          return (
            <button key={i.id} type="button" role="radio" aria-checked={selected} title={i.hint} onClick={() => setIntensity(i.id)} className={segmentClass(selected)}>
              {i.label}
            </button>
          );
        })}
      </div>

      {defend && (
        <>
          <div role="radiogroup" aria-label="Question style" className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground mr-1">Questions</span>
            {STYLES.map((s) => {
              const selected = settings.style === s.id;
              return (
                <button key={s.id} type="button" role="radio" aria-checked={selected} title={s.hint} onClick={() => setStyle(s.id)} className={segmentClass(selected)}>
                  {s.label}
                </button>
              );
            })}
          </div>

          <div role="group" aria-label="Focus" className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground mr-1">Focus</span>
            {FOCUSES.map((f) => (
              <button key={f.id} type="button" aria-pressed={settings.focus.includes(f.id)} onClick={() => toggleFocus(f.id)} className={chipClass(settings.focus.includes(f.id))}>
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length === 0 ? (
              <span className="text-muted-foreground">Add projects in your vault to defend them.</span>
            ) : (
              <select
                aria-label="Project"
                value={settings.projectId ?? ''}
                onChange={(e) => setProject(e.target.value)}
                className="px-2 py-1.5 text-xs rounded-lg bg-secondary text-secondary-foreground border border-border"
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </>
      )}
    </div>
  );
}
