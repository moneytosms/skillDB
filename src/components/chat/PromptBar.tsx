import { useState } from 'react';
import { Send, Square } from 'lucide-react';

type PromptBarProps = {
  status: 'submitted' | 'streaming' | 'ready' | 'error';
  onSend: (text: string) => void;
  onStop: () => void;
  /** Approximate token count of instructions plus all message text. */
  tokens: number;
  disabled?: boolean;
};

export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

export function PromptBar({ status, onSend, onStop, tokens, disabled }: PromptBarProps) {
  const [input, setInput] = useState('');
  const busy = status === 'submitted' || status === 'streaming';

  const submit = () => {
    const text = input.trim();
    if (!text || busy || disabled) return;
    setInput('');
    onSend(text);
  };

  return (
    <div className="bg-card border-t md:border border-border md:rounded-b-2xl p-4 shadow-sm z-10 pb-8 md:pb-4 flex flex-col">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex gap-2 relative items-end"
      >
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
            disabled={!input.trim() || disabled}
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
