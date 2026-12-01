import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { COACH_PRESETS, type PromptDef } from '../../lib/ai/prompts';
import { cn } from '../../lib/utils';

type PresetPickerProps = {
  onPick: (preset: PromptDef) => void;
  className?: string;
};

/** "New chat" button with a keyboard-accessible menu of Coach presets. */
export function PresetPicker({ onPick, className }: PresetPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      close();
    }
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
      >
        <Plus size={16} />
        New chat
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Choose a preset"
          onKeyDown={onMenuKey}
          className="absolute left-0 right-0 top-full mt-1 z-30 bg-popover border border-border rounded-xl shadow-lg p-1 max-h-80 overflow-y-auto"
        >
          {COACH_PRESETS.map((p, i) => (
            <button
              key={p.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setOpen(false);
                onPick(p);
              }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-secondary focus:bg-secondary focus:outline-none"
            >
              <span className="block text-sm">{p.label}</span>
              <span className="block text-xs text-muted-foreground">{p.description}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
