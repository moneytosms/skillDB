import { useRef, useState } from 'react';
import { Loader2, Paperclip, Send, Square, X } from 'lucide-react';
import { ACCEPT } from '../../lib/chat/attachments';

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
};

export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

export function PromptBar({ status, onSend, onStop, tokens, disabled, attachments = [], onAttach, onRemoveAttachment }: PromptBarProps) {
  const [input, setInput] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = status === 'submitted' || status === 'streaming';
  const reading = attachments.some((a) => a.text === null);
  const canSend = (!!input.trim() || attachments.length > 0) && !reading && !disabled;

  const submit = () => {
    const text = input.trim();
    if (!canSend || busy) return;
    setInput('');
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
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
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
