import { toast } from 'sonner';
import type { CoachToolName, CoachToolOutput } from '../../lib/ai/coachTools';
import { applyTool, previewTool, undoApply } from '../../lib/chat/applyTool';
import { useStore } from '../../store/useStore';
import { Button } from '../ui/button';

export type ToolCallCardProps = {
  toolName: CoachToolName;
  toolCallId: string;
  /** Tool input as streamed; undefined while state is 'input-streaming'. */
  input: unknown;
  state: 'input-streaming' | 'input-available' | 'output-available' | 'output-error' | string;
  /** Present once decided (state 'output-available'). */
  output?: CoachToolOutput;
  /** Called after Apply (store written) or Discard. Chat page forwards it to addToolOutput. */
  onDecide: (output: CoachToolOutput) => void;
};

export function ToolCallCard({ toolName, toolCallId, input, state, output, onDecide }: ToolCallCardProps) {
  const profile = useStore((s) => s.profile);

  if (state === 'input-streaming' || input === undefined) {
    return (
      <div className="bg-card border border-border rounded-xl p-4 text-sm" data-tool-call-id={toolCallId}>
        <p className="text-muted-foreground animate-pulse">Drafting a proposed change...</p>
      </div>
    );
  }

  const preview = previewTool(toolName, input, profile);

  const apply = async () => {
    let id: string;
    try {
      id = await applyTool(toolName, input);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not apply this change.');
      return;
    }
    const message = toolName === 'createJob' ? 'Added to Jobs' : 'Applied to Vault';
    toast.success(message, { action: { label: 'Undo', onClick: () => void undoApply(id) } });
    onDecide({ status: 'applied' });
  };

  return (
    <div className="bg-card border border-border rounded-xl p-4 text-sm space-y-3" data-tool-call-id={toolCallId}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">{preview.title}</p>
        {output && (
          <span className="text-xs text-muted-foreground">{output.status === 'applied' ? 'Applied' : 'Discarded'}</span>
        )}
      </div>
      {preview.rows.length > 0 && (
        <dl className="space-y-2">
          {preview.rows.map((row, i) => (
            <div key={i} className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">{row.label}</dt>
              {row.before !== undefined && (
                <dd className="text-muted-foreground line-through">
                  <span className="sr-only">Before: </span>
                  {row.before}
                </dd>
              )}
              <dd className="flex gap-2">
                <span className="text-xs font-medium text-muted-foreground shrink-0">
                  {row.before !== undefined ? '+' : 'New'}
                </span>
                <span>{row.after}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {preview.error && <p role="alert" className="text-sm">{preview.error}</p>}
      {!output && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void apply()} disabled={!!preview.error}>
            Apply
          </Button>
          <Button size="sm" variant="outline" onClick={() => onDecide({ status: 'discarded' })}>
            Discard
          </Button>
        </div>
      )}
    </div>
  );
}
