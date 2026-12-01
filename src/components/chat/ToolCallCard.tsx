import type { CoachToolName, CoachToolOutput } from '../../lib/ai/coachTools';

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

// Placeholder; real diff card + Apply/Discard lands in #34.
export function ToolCallCard({ toolName, output }: ToolCallCardProps) {
  return <div className="bg-card border border-border rounded-xl p-3 text-sm">Proposed {toolName}{output ? ` (${output.status})` : ''}</div>;
}
