import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DragDropProvider } from '@dnd-kit/react';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import { Check, GripVertical, Loader2, Plus, Sparkles, Square, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Bullet } from '@/src/store/useStore';
import { newBullet } from '@/src/lib/profile';
import { lintBullet } from '@/src/lib/bulletLint';
import { aiErrorMessage, rewriteBullet, useAI } from '@/src/lib/ai';
import { useHasModel } from '@/src/components/NeedsModel';
import { TagInput } from './TagInput';

type RewriteContext = { role: string; company: string };

type BulletListProps = {
  /** experience id, used for data-focus targets */
  expId: string;
  bullets: Bullet[];
  onChange: (next: Bullet[]) => void;
  context: RewriteContext;
};

export function BulletList({ expId, bullets, onChange, context }: BulletListProps) {
  const focusId = useRef<string | null>(null);

  const update = (id: string, patch: Partial<Bullet>) =>
    onChange(bullets.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const addBullet = () => {
    const b = newBullet();
    focusId.current = b.id;
    onChange([...bullets, b]);
  };

  return (
    <div className="flex flex-col gap-2">
      <DragDropProvider
        onDragEnd={(e) => {
          const s = e.operation.source;
          if (e.canceled || !isSortable(s) || s.initialIndex === s.index) return;
          const next = [...bullets];
          next.splice(s.index, 0, ...next.splice(s.initialIndex, 1));
          onChange(next);
        }}
      >
        <ul className="flex flex-col gap-2">
          {bullets.map((b, i) => (
            <BulletRow
              key={b.id}
              focus={`experience/${expId}/bullets/${b.id}`}
              bullet={b}
              index={i}
              isLast={i === bullets.length - 1}
              autoFocus={focusId.current === b.id}
              onFocused={() => (focusId.current = null)}
              context={context}
              onUpdate={(patch) => update(b.id, patch)}
              onDelete={() => onChange(bullets.filter((x) => x.id !== b.id))}
              onAddAfter={addBullet}
            />
          ))}
        </ul>
      </DragDropProvider>
      <button
        type="button"
        onClick={addBullet}
        className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm bg-secondary text-secondary-foreground border border-border hover:bg-accent"
      >
        <Plus className="w-4 h-4" /> Add bullet
      </button>
    </div>
  );
}

type BulletRowProps = {
  focus: string;
  bullet: Bullet;
  index: number;
  isLast: boolean;
  autoFocus: boolean;
  onFocused: () => void;
  context: RewriteContext;
  onUpdate: (patch: Partial<Bullet>) => void;
  onDelete: () => void;
  onAddAfter: () => void;
};

function BulletRow({ focus, bullet, index, isLast, autoFocus, onFocused, context, onUpdate, onDelete, onAddAfter }: BulletRowProps) {
  const { ref, handleRef, isDragging } = useSortable({ id: bullet.id, index });
  const textRef = useRef<HTMLTextAreaElement>(null);
  const hasModel = useHasModel('rewrite');
  const { run, stop, running } = useAI();
  const [variants, setVariants] = useState<string[] | null>(null);
  const issues = lintBullet(bullet.text);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [bullet.text]);

  useEffect(() => {
    if (autoFocus) {
      textRef.current?.focus();
      onFocused();
    }
  }, [autoFocus, onFocused]);

  const rewrite = async () => {
    setVariants(null);
    try {
      const result = await run((signal) => rewriteBullet(bullet.text, context, signal));
      if (result?.length) setVariants(result);
    } catch (err) {
      toast.error(aiErrorMessage(err));
    }
  };

  return (
    <li ref={ref} data-focus={focus} className={`flex gap-2 p-2 rounded-lg bg-secondary border border-border ${isDragging ? 'opacity-60' : ''}`}>
      <button
        ref={handleRef}
        type="button"
        aria-label={`Reorder bullet ${index + 1}`}
        className="mt-2 h-fit cursor-grab text-muted-foreground"
      >
        <GripVertical className="w-4 h-4" />
      </button>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <textarea
          ref={textRef}
          rows={1}
          aria-label={`Bullet ${index + 1}`}
          value={bullet.text}
          onChange={(e) => onUpdate({ text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (isLast) onAddAfter();
            }
          }}
          placeholder="What you did and what changed, e.g. Cut checkout errors 30% by adding retries"
          className="w-full px-3 py-2 text-sm resize-none overflow-hidden"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {bullet.text.trim() && issues.length === 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border text-xs text-muted-foreground">
              <Check className="w-3 h-3" /> Looks strong
            </span>
          )}
          {issues.map((issue) => (
            <span key={issue.rule} className="px-2 py-0.5 rounded-md border border-border text-xs text-muted-foreground">
              {issue.message}
            </span>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_14rem]">
          <TagInput
            label={`Skills for bullet ${index + 1}`}
            value={bullet.skills}
            onChange={(skills) => onUpdate({ skills })}
            placeholder="Skills used, press Enter"
          />
          <input
            aria-label={`Impact for bullet ${index + 1}`}
            value={bullet.metric ?? ''}
            onChange={(e) => onUpdate({ metric: e.target.value || undefined })}
            placeholder="Impact, e.g. -40% p99 latency"
            className="w-full px-2 py-1 text-xs"
          />
        </div>
        {variants && (
          <div className="bg-popover border border-border rounded-lg shadow-sm p-2 flex flex-col gap-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-muted-foreground">Pick a rewrite to replace this bullet</span>
              <button
                type="button"
                aria-label="Dismiss rewrites"
                onClick={() => setVariants(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {variants.map((v, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onUpdate({ text: v });
                  setVariants(null);
                }}
                className="text-left text-sm px-2 py-1.5 rounded-md hover:bg-accent"
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        {running ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs bg-secondary border border-border hover:bg-accent"
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <Square className="w-3 h-3" /> Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={rewrite}
            disabled={!hasModel || !bullet.text.trim()}
            title={hasModel ? 'Suggest 3 stronger versions' : 'Add an AI model in Settings to rewrite'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs bg-secondary border border-border hover:bg-accent disabled:opacity-50 disabled:pointer-events-none"
          >
            <Sparkles className="w-3 h-3" /> Rewrite
          </button>
        )}
        <button
          type="button"
          aria-label={`Delete bullet ${index + 1}`}
          onClick={onDelete}
          className="self-end p-1 text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </li>
  );
}
