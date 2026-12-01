import { Monitor, Moon, Sun } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { SectionHeader, SettingRow } from './SectionHeader';

const MODES = [
  ['system', Monitor, 'System'],
  ['light', Sun, 'Light'],
  ['dark', Moon, 'Dark'],
] as const;

export default function Appearance() {
  const { preferences, updatePreferences } = useStore();
  return (
    <>
      <SectionHeader title="Appearance" description="Changes apply immediately across the app." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <SettingRow label="Mode" help="Follow your system, or force light or dark.">
          <div role="group" aria-label="Color mode" className="flex items-center gap-1 bg-muted p-1 rounded-lg border border-border">
            {MODES.map(([value, Icon, label]) => (
              <button
                key={value}
                onClick={() => updatePreferences({ theme: value })}
                aria-pressed={preferences.theme === value}
                className={`flex flex-1 items-center justify-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  preferences.theme === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>
        </SettingRow>
      </div>

      <h3 className="text-sm font-medium text-muted-foreground mt-8 mb-3">Preview</h3>
      <div aria-hidden="true" className="bg-background border border-border rounded-xl p-6 grid gap-4 sm:grid-cols-2">
        <div className="bg-card border border-border rounded-xl p-4 shadow-sm grid gap-3">
          <p className="font-medium text-sm">Senior Data Engineer</p>
          <p className="text-xs text-muted-foreground">Tailored 2 h ago · 1 page</p>
          <input tabIndex={-1} readOnly value="Paste a job description" className="px-3 py-2 text-sm text-muted-foreground" />
          <div className="flex gap-2">
            <span className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm font-medium">Generate</span>
            <span className="bg-secondary border border-border rounded-md px-3 py-1.5 text-sm font-medium shadow-sm">Preview</span>
          </div>
        </div>
        <div className="bg-popover border border-border rounded-xl p-4 shadow-lg grid gap-3 content-start">
          <p className="font-medium text-sm">Floating panel</p>
          <label className="flex items-center gap-2 text-sm"><input tabIndex={-1} type="checkbox" readOnly checked /> Include resumes</label>
          <label className="flex items-center gap-2 text-sm"><input tabIndex={-1} type="checkbox" readOnly /> Include API keys</label>
          <label className="flex items-center gap-2 text-sm"><input tabIndex={-1} type="radio" readOnly checked /> One page</label>
        </div>
      </div>
    </>
  );
}
