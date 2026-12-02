import { useEffect, useRef, useState } from "react";

export type ColumnOption = { id: string; label: string; locked?: boolean };

type Props = {
  columns: ColumnOption[];
  visible: Record<string, boolean>;
  onToggle: (id: string, shown: boolean) => void;
};

/** Button + floating panel of column checkboxes. Closes on outside click or Escape. */
export function ColumnPicker({ columns, visible, onToggle }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="px-3 py-1.5 text-sm rounded-lg border border-border bg-card hover:bg-secondary"
      >
        Columns
      </button>
      {open && (
        <div
          role="group"
          aria-label="Visible columns"
          className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-border bg-popover p-2 shadow-sm"
        >
          {columns.map((c) => (
            <label
              key={c.id}
              className="flex items-center gap-2 px-2 py-1.5 text-sm rounded-lg hover:bg-secondary"
            >
              <input
                type="checkbox"
                className="size-4"
                checked={visible[c.id] !== false}
                disabled={c.locked}
                onChange={(e) => onToggle(c.id, e.target.checked)}
              />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
