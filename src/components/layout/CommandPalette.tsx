import { lazy, Suspense, useEffect, useState } from 'react';
import { Cpu, Download, Keyboard, Monitor, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/src/components/ui/command';
import { NAV_ITEMS } from '@/src/lib/nav';
import type { Theme } from '@/src/lib/theme';
import { useStore } from '@/src/store/useStore';
import { useOmniboxActions } from '@/src/components/omnibox/useOmniboxActions';
import { DETECTED_LABEL } from '@/src/components/omnibox/labels';

const ModelPickerDialog = lazy(() => import('@/src/components/ModelSelector').then((m) => ({ default: m.ModelPickerDialog })));

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: () => void;
  onShortcuts: () => void;
};

const THEMES: [Theme, typeof Sun, string][] = [
  ['system', Monitor, 'System'],
  ['light', Sun, 'Light'],
  ['dark', Moon, 'Dark'],
];

export function CommandPalette({ open, onOpenChange, onExport, onShortcuts }: Props) {
  const navigate = useNavigate();
  const updatePreferences = useStore((s) => s.updatePreferences);
  const preferences = useStore((s) => s.preferences);
  const [pickModel, setPickModel] = useState(false);
  const [search, setSearch] = useState('');
  const { detected, actions } = useOmniboxActions(search, () => onOpenChange(false));
  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <>
      <CommandDialog open={open} onOpenChange={onOpenChange} showCloseButton={false}>
        <CommandInput placeholder="Type a command, or paste a job description, bullet or link" value={search} onValueChange={setSearch} />
        <CommandList>
          <CommandEmpty>No matching command.</CommandEmpty>
          {actions.length > 0 && (
            <CommandGroup heading={`Detected: ${DETECTED_LABEL[detected.kind]}`} forceMount>
              {actions.map((a) => (
                <CommandItem key={a.id} value={`detected ${a.id}`} forceMount disabled={a.disabled} onSelect={() => void a.run()}>
                  <span className="flex flex-col">
                    <span>{a.label}</span>
                    {a.hint && <span className="text-xs text-muted-foreground">{a.hint}</span>}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Go to">
            {NAV_ITEMS.map(({ to, label, icon: Icon, key }) => (
              <CommandItem key={to} onSelect={() => run(() => navigate(to))}>
                <Icon /> {label}
                <CommandShortcut>G {key.toUpperCase()}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Theme">
            {THEMES.map(([theme, Icon, label]) => (
              <CommandItem key={theme} value={`theme ${label}`} onSelect={() => run(() => updatePreferences({ theme }))}>
                <Icon /> {label} theme
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="AI">
            <CommandItem onSelect={() => run(() => setPickModel(true))}>
              <Cpu /> Change default model
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Data">
            <CommandItem onSelect={() => run(onExport)}>
              <Download /> Export data
            </CommandItem>
            <CommandItem onSelect={() => run(onShortcuts)}>
              <Keyboard /> Keyboard shortcuts
              <CommandShortcut>?</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
      {pickModel && (
        <Suspense fallback={null}>
          <ModelPickerDialog
            open={pickModel}
            onOpenChange={setPickModel}
            title="Default model"
            value={{ provider: preferences.aiProvider, model: preferences.aiModel }}
            onSelect={(ref) => updatePreferences({ aiProvider: ref.provider, aiModel: ref.model })}
          />
        </Suspense>
      )}
    </>
  );
}
