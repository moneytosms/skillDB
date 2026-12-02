import { useCallback, useEffect, useRef, useState } from 'react';
import { TaskModelSelector } from '../components/ModelSelector';
import { NeedsModel, useHasModel } from '../components/NeedsModel';
import { ChatView } from '../components/chat/ChatView';
import { ThreadList } from '../components/chat/ThreadList';
import { PromptBar } from '../components/chat/PromptBar';
import { createThread, listThreads, type Thread } from '../lib/chat/threads';
import { MessagesSquare, Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

export default function InterviewChat() {
  const hasModel = useHasModel('chat');
  const [thread, setThread] = useState<Thread | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [listOpen, setListOpen] = useState(false);

  // StrictMode runs effects twice; the ref keeps the first load from creating two threads.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    (async () => {
      const [latest] = await listThreads();
      const next = latest ?? (await createThread('coach'));
      setThread((t) => t ?? next);
    })();
  }, []);

  const select = useCallback((t: Thread) => {
    setThread(t);
    setListOpen(false);
    setRefreshKey((k) => k + 1);
  }, []);
  const onSaved = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh)] w-full max-w-6xl mx-auto md:p-6 p-0">
      <div className="bg-card border-b md:border border-border md:rounded-t-2xl p-4 md:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Sparkles size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold">Interview Coach</h2>
            <p className="text-sm text-muted-foreground">Practice questions tailored to your profile</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasModel && (
            <button
              type="button"
              onClick={() => setListOpen((o) => !o)}
              aria-label={listOpen ? 'Hide chats' : 'Show chats'}
              aria-expanded={listOpen}
              className="md:hidden p-2 rounded-lg border border-border hover:bg-secondary transition-colors"
            >
              <MessagesSquare size={18} />
            </button>
          )}
          <TaskModelSelector task="chat" className="max-w-56 text-xs" />
        </div>
      </div>

      {!hasModel ? (
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-background md:border-x md:border-b border-border md:rounded-b-2xl">
          <NeedsModel feature="Interview Coach" />
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 relative">
          <aside
            className={cn(
              'w-64 shrink-0 bg-card border-r md:border-l md:border-b border-border md:rounded-bl-2xl min-h-0',
              listOpen ? 'absolute inset-y-0 left-0 z-20 flex flex-col shadow-sm' : 'hidden md:flex md:flex-col',
            )}
          >
            <ThreadList activeId={thread?.id} refreshKey={refreshKey} onSelect={select} />
          </aside>
          <div className="flex flex-col flex-1 min-w-0 min-h-0">
            {thread ? (
              <ChatView key={thread.id} thread={thread} onSaved={onSaved} onSelectThread={select} />
            ) : (
              <>
                <div className="flex-1 bg-background md:border-x border-border" />
                <PromptBar status="ready" onSend={() => {}} onStop={() => {}} tokens={0} disabled />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
