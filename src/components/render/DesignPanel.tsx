import { useState } from 'react';
import { DragDropProvider } from '@dnd-kit/react';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import { GripVertical, Loader2, Minimize2 } from 'lucide-react';
import { toast } from 'sonner';
import { renderSvg } from '../../lib/render';
import { fitToOnePage, longestItems } from '../../lib/render/fit';
import { DEFAULT_OPTIONS, type RenderOptions, type SectionKey } from '../../lib/render/options';
import { countPages } from '../../lib/render/pages';
import { TEMPLATES, findTemplate } from '../../lib/render/templates';

const SECTION_LABELS: Record<SectionKey, string> = {
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  awards: 'Awards & certifications',
};
const ALL_SECTIONS = Object.keys(SECTION_LABELS) as SectionKey[];

type Props = { options: RenderOptions; onChange: (o: RenderOptions) => void; source: string; data: unknown };

function Slider({ label, value, unit, min, max, step, onChange }: {
  label: string; value: number; unit: string; min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between text-muted-foreground mb-1">
        {label} <span className="text-foreground tabular-nums">{value}{unit}</span>
      </span>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function SectionRow({ id, index, visible, onToggle }: { id: SectionKey; index: number; visible: boolean; onToggle: () => void }) {
  const { ref, handleRef, isDragging } = useSortable({ id, index });
  return (
    <li ref={ref} className={`flex items-center gap-2 px-2 py-1.5 rounded-md bg-secondary text-sm ${isDragging ? 'opacity-60' : ''}`}>
      <button ref={handleRef} type="button" aria-label={`Reorder ${SECTION_LABELS[id]}`} className="cursor-grab text-muted-foreground">
        <GripVertical size={14} />
      </button>
      <label className="flex items-center gap-2 flex-1">
        <input type="checkbox" checked={visible} onChange={onToggle} />
        <span className={visible ? '' : 'text-muted-foreground line-through'}>{SECTION_LABELS[id]}</span>
      </label>
    </li>
  );
}

// Form controls for the PDF design. Every change goes straight to the (debounced) preview.
export function DesignPanel({ options, onChange, source, data }: Props) {
  const [fitting, setFitting] = useState(false);
  const set = <K extends keyof RenderOptions>(k: K, v: RenderOptions[K]) => onChange({ ...options, [k]: v });
  const order = [...options.sections, ...ALL_SECTIONS.filter((s) => !options.sections.includes(s))];

  const fit = async () => {
    setFitting(true);
    try {
      const r = await fitToOnePage(options, async (o) => countPages((await renderSvg(source, data, o)).svg));
      if (r.fits) {
        onChange(r.options);
        toast.success(r.options === options ? 'Already fits on one page' : 'Fitted to one page');
      } else {
        const items = longestItems(data).map((t) => `"${t.length > 70 ? t.slice(0, 70) + '...' : t}"`);
        toast.warning('Still more than one page at the smallest readable size', {
          description: items.length ? `Shorten the longest items: ${items.join('; ')}` : 'Hide a section or remove entries.',
          duration: 10000,
        });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Fit failed');
    } finally {
      setFitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <label className="block text-sm">
        <span className="block text-muted-foreground mb-1">Template</span>
        <select
          className="w-full px-3 py-2 text-sm"
          value={options.template}
          onChange={(e) => onChange({ ...options, template: e.target.value, accent: findTemplate(e.target.value).accent ?? DEFAULT_OPTIONS.accent })}
        >
          {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="block text-muted-foreground mb-1">Font</span>
          <select className="w-full px-3 py-2 text-sm" value={options.font} onChange={(e) => set('font', e.target.value as RenderOptions['font'])}>
            <option value="sans">Sans (Inter)</option>
            <option value="serif">Serif (Libertinus)</option>
            <option value="mono">Mono (DejaVu)</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="block text-muted-foreground mb-1">Page size</span>
          <select className="w-full px-3 py-2 text-sm" value={options.paper} onChange={(e) => set('paper', e.target.value as RenderOptions['paper'])}>
            <option value="a4">A4</option>
            <option value="us-letter">US Letter</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Accent colour</span>
        <input type="color" aria-label="Accent colour" value={options.accent} onChange={(e) => set('accent', e.target.value)} className="h-8 w-12 p-0.5" />
      </label>

      <Slider label="Font size" unit="pt" min={9} max={12} step={0.5} value={options.fontSize} onChange={(v) => set('fontSize', v)} />
      <Slider label="Margins" unit="in" min={0.4} max={1} step={0.1} value={options.margin} onChange={(v) => set('margin', v)} />
      <Slider label="Line spacing" unit="em" min={0.4} max={1} step={0.05} value={options.leading} onChange={(v) => set('leading', v)} />

      <div>
        <span className="block text-sm text-muted-foreground mb-1">Sections (drag to reorder)</span>
        <DragDropProvider
          onDragEnd={(e) => {
            const s = e.operation.source;
            if (e.canceled || !isSortable(s) || s.initialIndex === s.index) return;
            const next = [...order];
            next.splice(s.index, 0, ...next.splice(s.initialIndex, 1));
            set('sections', next.filter((k) => options.sections.includes(k)));
          }}
        >
          <ul className="space-y-1">
            {order.map((k, i) => (
              <SectionRow
                key={k}
                id={k}
                index={i}
                visible={options.sections.includes(k)}
                onToggle={() => set('sections', options.sections.includes(k) ? options.sections.filter((s) => s !== k) : order.filter((s) => s === k || options.sections.includes(s)))}
              />
            ))}
          </ul>
        </DragDropProvider>
      </div>

      <button
        type="button"
        onClick={fit}
        disabled={fitting}
        className="w-full flex items-center justify-center gap-2 bg-secondary text-secondary-foreground border border-border px-3 py-2 rounded-lg hover:bg-accent text-sm font-medium disabled:opacity-50"
      >
        {fitting ? <Loader2 size={16} className="animate-spin" /> : <Minimize2 size={16} />} Fit to one page
      </button>
      <button type="button" onClick={() => onChange({ ...DEFAULT_OPTIONS, template: options.template, accent: findTemplate(options.template).accent ?? DEFAULT_OPTIONS.accent })} className="w-full text-xs text-muted-foreground hover:text-foreground">
        Reset design
      </button>
    </div>
  );
}
