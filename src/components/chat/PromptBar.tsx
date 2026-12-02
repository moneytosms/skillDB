import { useEffect, useRef, useState } from 'react';
import { Loader2, Paperclip, Send, Square, X } from 'lucide-react';
import { ACCEPT } from '../../lib/chat/attachments';
import { useJobs } from '../../lib/jobs/useJobs';
import type { Job } from '../../lib/jobs/types';
import { cn } from '../../lib/utils';

/** A file attached to the next message. `text` is null while it is being read. */
export type Attachment = { id: string; name: string; text: string | null };

type PromptBarProps = {
  status: 'submitted' | 'streaming' | 'ready' | 'error';
  /** Text may be empty when attachments are ready to send. */
  onSend: (text: string) => void;
  onStop: () => void;
  /** Approximate token count of instructions plus all message text. */
  tokens: number;
  disabled?: boolean;
  attachments?: Attachment[];
  onAttach?: (files: FileList | File[]) => void;
  onRemoveAttachment?: (id: string) => void;
  /** Called when the user picks a job from the @ mention list. The @query is removed from the text. */
  onMentionJob?: (job: Job) => void;
};

export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

/** An "@" at the start or after a space, then an optional query, ending at the caret. */
const MENTION = /(^|\s)@([\w ]{0,20})$/;
const MAX_MENTIONS = 6;

export function PromptBar({
  status,
  onSend,
  onStop,
  tokens,
  disabled,
  attachments = [],
  onAttach,
  onRemoveAttachment,
  onMentionJob,
}: PromptBarProps) {
  const [input, setInput] = useState('');
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const jobs = useJobs();
  const busy = status === 'submitted' || status === 'streaming';
  const reading = attachments.some((a) => a.text === null);
  const canSend = (!!input.trim() || attachments.length > 0) && !reading && !disabled;

  const mention = MENTION.exec(input.slice(0, caret));
  const query = mention ? mention[2].trim().toLowerCase() : '';
  const matches =
    mention && mention[0] !== closedFor
      ? jobs.filter((j) => `${j.company} ${j.role}`.toLowerCase().includes(query)).slice(0, MAX_MENTIONS)
      : [];
  const open = matches.length > 0;
  const index = Math.min(active, matches.length - 1);

  useEffect(() => {
    if (pendingCaret.current === null || !textRef.current) return;
    textRef.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [input]);

  const pick = (job: Job) => {
    if (!mention) return;
    const start = mention.index + mention[1].length;
    setInput(input.slice(0, start) + input.slice(caret));
    setCaret(start);
    setClosedFor(null);
    pendingCaret.current = start;
    onMentionJob?.(job);
  };

  const submit = () => {
    const text = input.trim();
    if (!canSend || busy) return;
    setInput('');
    setCaret(0);
    onSend(text);
  };

  return (
    <div className="bg-card border-t md:border border-border md:rounded-b-2xl p-4 shadow-sm z-10 pb-8 md:pb-4 flex flex-col">
      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2 mb-2" aria-label="Attachments">
          {attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-1.5 pl-3 pr-1 py-1 text-xs bg-secondary text-secondary-foreground border border-border rounded-full">
              {a.text === null && <Loader2 size={12} className="animate-spin" />}
              <span className="truncate max-w-48">{a.name}</span>
              {a.text === null && <span className="text-muted-foreground">Reading...</span>}
              <button
                type="button"
                onClick={() => onRemoveAttachment?.(a.id)}
                aria-label={`Remove ${a.name}`}
                className="p-0.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex gap-2 relative items-end"
      >
        {open && (
          <ul role="listbox" aria-label="Jobs" className="absolute bottom-full left-0 right-0 mb-2 p-1 bg-popover text-popover-foreground border border-border rounded-xl shadow-md z-20">
            {matches.map((job, i) => (
              <li
                key={job.id}
                role="option"
                aria-selected={i === index}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(job);
                }}
                className={cn('px-3 py-2 rounded-lg cursor-pointer', i === index && 'bg-accent text-accent-foreground')}
              >
                <span className="block text-sm truncate">{job.company}</span>
                <span className="block text-xs text-muted-foreground truncate">{job.role}</span>
              </li>
            ))}
          </ul>
        )}
        {onAttach && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              data-testid="attach-input"
              onChange={(e) => {
                if (e.target.files?.length) onAttach(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach file"
              disabled={disabled}
              className="bg-secondary text-secondary-foreground border border-border p-3 rounded-xl hover:bg-accent transition-colors disabled:opacity-50 flex-shrink-0 h-[52px] w-[52px] flex items-center justify-center"
            >
              <Paperclip size={18} />
            </button>
          </>
        )}
        <textarea
          ref={textRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setCaret(e.target.selectionStart);
            setActive(0);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            if (open) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : -1;
                setActive((index + step + matches.length) % matches.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                pick(matches[index]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setClosedFor(mention?.[0] ?? null);
                return;
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Type your answer, or ask a question..."
          aria-label="Message"
          disabled={disabled}
          className="w-full px-4 py-3 text-sm rounded-xl resize-none min-h-[52px] max-h-32"
          rows={1}
        />
        {busy ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop"
            className="bg-secondary text-secondary-foreground border border-border p-3 rounded-xl hover:bg-accent transition-colors flex-shrink-0 h-[52px] w-[52px] flex items-center justify-center"
          >
            <Square size={18} />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send"
            disabled={!canSend}
            className="bg-primary text-primary-foreground p-3 rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 h-[52px] w-[52px] flex items-center justify-center"
          >
            <Send size={20} />
          </button>
        )}
      </form>
      <div className="flex justify-between mt-2 text-xs text-muted-foreground font-mono">
        <span>AI can make mistakes. Practice your answers carefully.</span>
        <span aria-label="Context size">~{tokens} tokens</span>
      </div>
    </div>
  );
}
