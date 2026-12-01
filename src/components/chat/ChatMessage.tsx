import { useState } from 'react';
import { Copy, GitBranch, Pencil, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { CoachToolName, CoachToolOutput, CoachUIMessage } from '../../lib/ai/coachTools';
import { parseAttachment } from '../../lib/chat/attachments';
import { cn } from '../../lib/utils';
import { ToolCallCard } from './ToolCallCard';
import { Markdown } from './Markdown';

type ChatMessageProps = {
  message: CoachUIMessage;
  /** Last assistant message gets Regenerate. */
  isLast: boolean;
  busy: boolean;
  onRegenerate: () => void;
  onEditResend: (text: string) => void;
  onBranch: () => void;
  onToolDecide: (tool: CoachToolName, toolCallId: string, output: CoachToolOutput) => void;
};

const actionClass =
  'p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors disabled:opacity-50';

type ToolPart = { type: string; toolCallId: string; state: string; input?: unknown; output?: unknown };

/** Message text without attachment parts. */
const ownText = (message: CoachUIMessage) =>
  message.parts.map((p) => (p.type === 'text' && !parseAttachment(p.text) ? p.text : '')).join('');

function AttachmentChip({ name, text }: { name: string; text: string }) {
  return (
    <details className="text-xs bg-secondary text-secondary-foreground border border-border rounded-lg">
      <summary className="cursor-pointer px-3 py-1.5">Attached: {name}</summary>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap px-3 pb-2 font-mono">{text}</pre>
    </details>
  );
}

export function ChatMessage({ message, isLast, busy, onRegenerate, onEditResend, onBranch, onToolDecide }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const copy = async () => {
    await navigator.clipboard.writeText(ownText(message));
    toast.success('Message copied');
  };

  const startEdit = () => {
    setDraft(ownText(message));
    setEditing(true);
  };

  const submitEdit = () => {
    const text = draft.trim();
    if (!text) return;
    setEditing(false);
    onEditResend(text);
  };

  return (
    <div className={cn('group flex w-full flex-col', isUser ? 'items-end' : 'items-start')}>
      {editing ? (
        <form
          className="w-full max-w-[85%] md:max-w-[75%] flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitEdit();
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitEdit();
              }
              if (e.key === 'Escape') setEditing(false);
            }}
            aria-label="Edit message"
            className="w-full px-3 py-2 text-sm rounded-xl resize-none"
            rows={3}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 text-xs rounded-lg border border-border hover:bg-secondary">
              Cancel
            </button>
            <button type="submit" disabled={!draft.trim()} className="px-3 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              Send
            </button>
          </div>
        </form>
      ) : (
        <div
          className={cn(
            'max-w-[85%] md:max-w-[75%] px-4 py-3 rounded-2xl space-y-2',
            isUser
              ? 'bg-primary text-primary-foreground rounded-tr-sm'
              : 'bg-card border border-border text-card-foreground rounded-tl-sm shadow-sm',
          )}
        >
          {message.parts.map((part, i) => {
            if (part.type === 'text') {
              const file = parseAttachment(part.text);
              if (file) return <AttachmentChip key={i} name={file.name} text={file.text} />;
              return isUser ? (
                <p key={i} className="whitespace-pre-wrap text-sm">
                  {part.text}
                </p>
              ) : (
                <Markdown key={i}>{part.text}</Markdown>
              );
            }
            if (part.type === 'reasoning') {
              return (
                <details key={i} className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Reasoning</summary>
                  <p className="whitespace-pre-wrap mt-1">{part.text}</p>
                </details>
              );
            }
            if (part.type.startsWith('tool-')) {
              const tp = part as unknown as ToolPart;
              const toolName = tp.type.slice(5) as CoachToolName;
              return (
                <ToolCallCard
                  key={tp.toolCallId}
                  toolName={toolName}
                  toolCallId={tp.toolCallId}
                  input={tp.input}
                  state={tp.state}
                  output={tp.output as CoachToolOutput | undefined}
                  onDecide={(output) => onToolDecide(toolName, tp.toolCallId, output)}
                />
              );
            }
            return null;
          })}
        </div>
      )}
      {!editing && (
        <div className="flex gap-1 mt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button type="button" onClick={copy} aria-label="Copy message" className={actionClass}>
            <Copy size={14} />
          </button>
          {isUser && (
            <button type="button" onClick={startEdit} disabled={busy} aria-label="Edit and resend" className={actionClass}>
              <Pencil size={14} />
            </button>
          )}
          {!isUser && isLast && (
            <button type="button" onClick={onRegenerate} disabled={busy} aria-label="Regenerate" className={actionClass}>
              <RotateCcw size={14} />
            </button>
          )}
          <button type="button" onClick={onBranch} disabled={busy} aria-label="Branch from here" className={actionClass}>
            <GitBranch size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
