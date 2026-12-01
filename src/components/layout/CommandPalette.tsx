import { Download, Keyboard, Monitor, Moon, Sun } from 'lucide-react';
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
  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} showCloseButton={false}>
      <CommandInput placeholder="Type a command or search" />
      <CommandList>
        <CommandEmpty>No matching command.</CommandEmpty>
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
  );
}
