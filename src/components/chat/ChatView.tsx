import { useEffect, useMemo, useRef } from 'react';
import { useChat } from '@ai-sdk/react';
import { DirectChatTransport, ToolLoopAgent, lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import { Loader2 } from 'lucide-react';
import { ensureVaultUnlocked, useStore } from '../../store/useStore';
import { taskModel } from '../../lib/ai/taskModel';
import { getPrompt } from '../../lib/ai/prompts';
import { coachTools, type CoachUIMessage } from '../../lib/ai/coachTools';
import { aiErrorMessage } from '../../lib/ai/useAI';
import { branchThread, getThread, messageText, updateThread, type Thread } from '../../lib/chat/threads';
import { ChatMessage } from './ChatMessage';
import { PromptBar, estimateTokens } from './PromptBar';

type ChatViewProps = {
  thread: Thread;
  /** Called after the thread is written to the db. */
  onSaved?: () => void;
  /** Called with a newly branched thread so the page can select it. */
  onSelectThread?: (thread: Thread) => void;
};

const SUGGESTIONS = [
  'Ask me a behavioral question',
  'What are my strengths?',
  'Any resume gaps to address?',
  'Help me introduce myself',
];

export function ChatView({ thread, onSaved, onSelectThread }: ChatViewProps) {
  const profile = useStore((s) => s.profile);
  const instructions =
    getPrompt(thread.preset) +
    (thread.includeProfile ? '\n\nUser profile (JSON, ids are needed for tool calls):\n' + JSON.stringify(profile) : '');

  const agent = useMemo(() => new ToolLoopAgent({ model: taskModel('chat'), instructions, tools: coachTools }), [instructions]);
  const transport = useMemo(() => new DirectChatTransport({ agent }), [agent]);

  const { messages, sendMessage, regenerate, stop, status, error, setMessages, addToolOutput } = useChat<CoachUIMessage>({
    id: thread.id,
    messages: thread.messages as CoachUIMessage[],
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  });

  const busy = status === 'submitted' || status === 'streaming';

  // Persist when a turn ends (ready or error).
  const prevStatus = useRef(status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = status;
    if (!(was === 'submitted' || was === 'streaming') || busy) return;
    void (async () => {
      const changes: Parameters<typeof updateThread>[1] = { messages };
      const current = await getThread(thread.id);
      const firstUser = messages.find((m) => m.role === 'user');
      if ((current?.title ?? thread.title) === 'New chat' && firstUser) {
        const title = messageText(firstUser).trim().slice(0, 60);
        if (title) changes.title = title;
      }
      await updateThread(thread.id, changes);
      onSaved?.();
    })();
  }, [status, busy, messages, thread.id, thread.title, onSaved]);

  // Auto-scroll while streaming unless the user scrolled up.
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, status]);
  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  const send = async (text: string) => {
    if (!(await ensureVaultUnlocked())) return;
    stick.current = true;
    await sendMessage({ text });
  };

  const retry = async () => {
    if (!(await ensureVaultUnlocked())) return;
    await regenerate();
  };

  const editResend = async (index: number, text: string) => {
    if (!(await ensureVaultUnlocked())) return;
    setMessages(messages.slice(0, index));
    stick.current = true;
    await sendMessage({ text });
  };

  const branch = async (messageId: string) => {
    const next = await branchThread({ ...thread, messages }, messageId);
    onSelectThread?.(next);
  };

  const tokens = estimateTokens(instructions.length + messages.reduce((n, m) => n + messageText(m).length, 0));

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto p-4 md:p-6 bg-background md:border-x border-border space-y-6">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <p className="text-sm text-muted-foreground">Ask about your profile, practice an interview, or pick a starter.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="px-3 py-1.5 text-xs bg-secondary text-secondary-foreground border border-border rounded-full hover:bg-accent transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <ChatMessage
            key={m.id}
            message={m}
            isLast={i === messages.length - 1}
            busy={busy}
            onRegenerate={() => void retry()}
            onEditResend={(text) => void editResend(i, text)}
            onBranch={() => void branch(m.id)}
            onToolDecide={(tool, toolCallId, output) => void addToolOutput({ tool, toolCallId, output: output as never })}
          />
        ))}
        {status === 'submitted' && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" />
            Coach is thinking...
          </div>
        )}
        {error && (
          <div role="alert" className="bg-destructive/10 border border-border rounded-xl p-3 text-sm flex items-center justify-between gap-3">
            <span>{aiErrorMessage(error)}</span>
            <button
              type="button"
              onClick={() => void retry()}
              className="px-3 py-1.5 text-xs rounded-lg bg-secondary text-secondary-foreground border border-border hover:bg-accent shrink-0"
            >
              Retry
            </button>
          </div>
        )}
      </div>
      <PromptBar status={status} onSend={(t) => void send(t)} onStop={() => void stop()} tokens={tokens} />
    </div>
  );
}
