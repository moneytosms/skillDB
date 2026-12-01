import { useEffect, useState } from 'react';
import { Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createThread, deleteThread, getThread, listThreads, updateThread, type Thread } from '../../lib/chat/threads';
import { cn } from '../../lib/utils';

type ThreadListProps = {
  activeId?: string;
  /** Bump to reload the list (e.g. after the chat saves). */
  refreshKey?: number;
  onSelect: (thread: Thread) => void;
};

const iconButton = 'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors';

export function ThreadList({ activeId, refreshKey = 0, onSelect }: ThreadListProps) {
  const [query, setQuery] = useState('');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const list = await listThreads(query);
      if (!cancelled) setThreads(list);
    }, query ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, refreshKey, tick]);

  const reselectIfActive = async (id: string) => {
    if (id !== activeId) return;
    const fresh = await getThread(id);
    if (fresh) onSelect(fresh);
  };

  const newChat = async () => {
    const thread = await createThread('coach');
    setQuery('');
    refresh();
    onSelect(thread);
  };

  const saveRename = async (id: string) => {
    const title = draft.trim();
    setRenamingId(null);
    if (!title) return;
    await updateThread(id, { title });
    refresh();
    await reselectIfActive(id);
  };

  const togglePin = async (thread: Thread) => {
    await updateThread(thread.id, { pinned: !thread.pinned });
    refresh();
    await reselectIfActive(thread.id);
  };

  const remove = async (thread: Thread) => {
    await deleteThread(thread.id);
    toast.success('Chat deleted');
    refresh();
    if (thread.id !== activeId) return;
    const rest = await listThreads();
    onSelect(rest[0] ?? (await createThread('coach')));
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-3 p-3">
      <button
        type="button"
        onClick={() => void newChat()}
        className="flex items-center justify-center gap-2 px-3 py-2 text-sm rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
      >
        <Plus size={16} />
        New chat
      </button>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search chats"
        aria-label="Search chats"
        className="w-full px-3 py-2 text-sm"
      />
      <ul className="flex-1 overflow-y-auto space-y-1" aria-label="Chats">
        {threads.length === 0 && <li className="text-xs text-muted-foreground px-2 py-1">No chats found.</li>}
        {threads.map((t) => (
          <li
            key={t.id}
            className={cn(
              'group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm',
              t.id === activeId ? 'bg-secondary text-secondary-foreground' : 'hover:bg-secondary/60',
            )}
          >
            {renamingId === t.id ? (
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void saveRename(t.id);
                  if (e.key === 'Escape') setRenamingId(null);
                }}
                onBlur={() => setRenamingId(null)}
                aria-label="Chat title"
                className="flex-1 min-w-0 px-2 py-1 text-sm"
                autoFocus
              />
            ) : (
              <button type="button" onClick={() => onSelect(t)} className="flex-1 min-w-0 text-left truncate flex items-center gap-1.5">
                {t.pinned && <Pin size={12} className="shrink-0 text-muted-foreground" aria-label="Pinned" />}
                <span className="truncate">{t.title}</span>
              </button>
            )}
            {renamingId !== t.id && (
              <div className="flex shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(t.title);
                    setRenamingId(t.id);
                  }}
                  aria-label={`Rename ${t.title}`}
                  className={iconButton}
                >
                  <Pencil size={14} />
                </button>
                <button type="button" onClick={() => void togglePin(t)} aria-label={`${t.pinned ? 'Unpin' : 'Pin'} ${t.title}`} className={iconButton}>
                  {t.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                </button>
                <button type="button" onClick={() => void remove(t)} aria-label={`Delete ${t.title}`} className={iconButton}>
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
