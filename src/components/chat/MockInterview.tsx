import type { Thread } from '../../lib/chat/threads';

export type MockInterviewProps = {
  thread: Thread;
  /** Called after the session summary is saved on the thread (updateThread(thread.id, { summary })). */
  onFinished: (summary: string) => void;
  onClose: () => void;
};

// Placeholder; real mock interview mode lands in #35.
export function MockInterview({ onClose }: MockInterviewProps) {
  return (
    <div className="p-6 text-sm text-muted-foreground">
      Mock interview mode is coming. <button type="button" onClick={onClose} className="underline">Back to chat</button>
    </div>
  );
}
