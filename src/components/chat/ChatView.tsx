import { useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DirectChatTransport, ToolLoopAgent, lastAssistantMessageIsCompleteWithToolCalls, type ChatTransport } from 'ai';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ensureVaultUnlocked, useStore } from '../../store/useStore';
import { taskModel } from '../../lib/ai/taskModel';
import { COACH_PRESETS, getPrompt, promptDef } from '../../lib/ai/prompts';
import { coachTools, type CoachUIMessage } from '../../lib/ai/coachTools';
import { aiErrorMessage } from '../../lib/ai/useAI';
import { branchThread, getThread, messageText, updateThread, type Thread } from '../../lib/chat/threads';
import { buildExportPrompt, buildSystemPrompt, buildTranscript, DEFAULT_SETTINGS, DEFEND_PRESET, type CoachSettings } from '../../lib/chat/coachMode';
import { getJob } from '../../lib/jobs/jobs';
import type { Job } from '../../lib/jobs/types';
import { ATTACHMENT_PREFIX, attachmentPart, attachmentText, parseAttachment } from '../../lib/chat/attachments';
import { stripThink } from '../../lib/chat/stripThink';
import { ChatMessage } from './ChatMessage';
import { CoachSettingsBar } from './CoachSettingsBar';
import { ExportPromptDialog } from './ExportPromptDialog';
import { PromptBar, estimateTokens, type Attachment } from './PromptBar';
import { MockInterview } from './MockInterview';
import { Markdown } from './Markdown';
import { cn } from '../../lib/utils';

type ChatViewProps = {
  thread: Thread;
  /** Called after the thread is written to the db. */
  onSaved?: () => void;
  /** Called with a newly branched thread so the page can select it. */
  onSelectThread?: (thread: Thread) => void;
};

const presetLabel = (id: string) => COACH_PRESETS.find((p) => p.id === id)?.label ?? promptDef(id).label;

const JD_LIMIT = 6000;

function salaryRange(job: Job): string | undefined {
  const cur = job.currency ? ` ${job.currency}` : '';
  if (job.salaryMin !== undefined && job.salaryMax !== undefined) return `${job.salaryMin}-${job.salaryMax}${cur}`;
  if (job.salaryMin !== undefined) return `from ${job.salaryMin}${cur}`;
  if (job.salaryMax !== undefined) return `up to ${job.salaryMax}${cur}`;
  return undefined;
}

/** Plain-text job context for the model: used in the system prompt of a job-linked thread and as an @job attachment. */
export function jobContextBlock(job: Job): string {
  const lines = ['Job being prepared for:', `Company: ${job.company}`, `Role: ${job.role}`];
  if (job.location) lines.push(`Location: ${job.location}`);
  if (job.remote) lines.push(`Remote: ${job.remote}`);
  const salary = salaryRange(job);
  if (salary) lines.push(`Salary range: ${salary}`);
  if (job.notes.trim()) lines.push(`Notes:\n${job.notes.trim()}`);
  const jd = job.jd?.trim();
  if (jd) lines.push(`Job description:\n${jd.slice(0, JD_LIMIT)}${jd.length > JD_LIMIT ? '\n[truncated]' : ''}`);
  return lines.join('\n');
}

export function ChatView({ thread, onSaved, onSelectThread }: ChatViewProps) {
  const profile = useStore((s) => s.profile);
  // Subscribe so prompt overrides from Settings > Prompts re-render this view.
  useStore((s) => s.preferences.prompts);
  const [preset, setPreset] = useState(thread.preset);
  const [includeProfile, setIncludeProfile] = useState(thread.includeProfile);
  const [summary, setSummary] = useState(thread.summary);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [mockOpen, setMockOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settings, setSettings] = useState<CoachSettings>(thread.settings ?? DEFAULT_SETTINGS);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [job, setJob] = useState<Job | null>(null);

  useEffect(() => {
    let live = true;
    if (!thread.jobId) {
      setJob(null);
      return;
    }
    void getJob(thread.jobId).then((j) => {
      if (live) setJob(j ?? null);
    });
    return () => {
      live = false;
    };
  }, [thread.jobId]);

  const promptArgs = {
    base: getPrompt(preset),
    preset,
    profile,
    includeProfile,
    jobBlock: job ? jobContextBlock(job) : undefined,
    settings,
  };
  const instructions = buildSystemPrompt(promptArgs);

  const mentionJob = (picked: Job) => {
    const id = `job:${picked.id}`;
    setAttachments((list) => (list.some((a) => a.id === id) ? list : [...list, { id, name: `@${picked.company}`, text: jobContextBlock(picked) }]));
  };

  // useChat builds its Chat once per id, so the transport must stay stable and read the latest instructions per request.
  const instructionsRef = useRef(instructions);
  instructionsRef.current = instructions;
  const transport = useMemo<ChatTransport<CoachUIMessage>>(() => {
    const direct = () =>
      new DirectChatTransport({
        agent: new ToolLoopAgent({
          model: taskModel('chat'),
          instructions: instructionsRef.current,
          tools: coachTools,
        }),
        sendReasoning: false,
      }) as unknown as ChatTransport<CoachUIMessage>;
    return {
      sendMessages: (opts) => direct().sendMessages(opts),
      reconnectToStream: (opts) => direct().reconnectToStream(opts),
    };
  }, []);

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
      if ((current?.title ?? thread.title) === 'New chat') {
        if (preset === DEFEND_PRESET) {
          const project = settings.projectId ? profile.projects.find((p) => p.id === settings.projectId) : undefined;
          changes.title = project ? `Defend: ${project.name}` : 'Defend my project';
        } else if (firstUser) {
          const title = firstUser.parts
            .flatMap((p) => (p.type === 'text' && !parseAttachment(p.text) ? [p.text] : []))
            .join(' ')
            .trim()
            .slice(0, 60);
          if (title) changes.title = title;
        }
      }
      await updateThread(thread.id, changes);
      onSaved?.();
    })();
  }, [status, busy, messages, thread.id, thread.title, onSaved, preset, settings, profile.projects]);

  // Persist after a tool decision: the tick renders after addToolOutput has updated the messages.
  const [decisionTick, setDecisionTick] = useState(0);
  useEffect(() => {
    if (!decisionTick) return;
    void updateThread(thread.id, { messages }).then(() => onSaved?.());
  }, [decisionTick]);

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

  const attach = (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      const id = crypto.randomUUID();
      setAttachments((list) => [...list, { id, name: file.name, text: null }]);
      attachmentText(file)
        .then((text) => setAttachments((list) => list.map((a) => (a.id === id ? { ...a, text } : a))))
        .catch((err) => {
          setAttachments((list) => list.filter((a) => a.id !== id));
          toast.error(`Could not read ${file.name}. ${err instanceof Error ? err.message : ''}`.trim());
        });
    }
  };

  const send = async (text: string) => {
    const ready = attachments.filter((a): a is Attachment & { text: string } => a.text !== null);
    if (!text && !ready.length) return;
    if (!(await ensureVaultUnlocked())) return;
    stick.current = true;
    setAttachments([]);
    await sendMessage({
      parts: [{ type: 'text', text: text || 'See the attached file.' }, ...ready.map((a) => attachmentPart(a.name, a.text))],
    });
  };

  const retry = async () => {
    if (!(await ensureVaultUnlocked())) return;
    await regenerate();
  };

  const editResend = async (index: number, text: string) => {
    if (!(await ensureVaultUnlocked())) return;
    const kept = messages[index].parts.filter((p) => p.type === 'text' && p.text.startsWith(ATTACHMENT_PREFIX));
    setMessages(messages.slice(0, index));
    stick.current = true;
    await sendMessage({ parts: [{ type: 'text', text }, ...kept] });
  };

  const branch = async (messageId: string) => {
    const next = await branchThread({ ...thread, preset, includeProfile, messages }, messageId);
    onSelectThread?.(next);
  };

  const choosePreset = async (id: string) => {
    setPreset(id);
    await updateThread(thread.id, { preset: id });
    onSaved?.();
  };

  const toggleProfile = async (checked: boolean) => {
    setIncludeProfile(checked);
    await updateThread(thread.id, { includeProfile: checked });
    onSaved?.();
  };

  const changeSettings = async (next: CoachSettings) => {
    setSettings(next);
    await updateThread(thread.id, { settings: next });
    onSaved?.();
  };

  const exportTranscript = messages
    .filter((m): m is CoachUIMessage & { role: 'user' | 'assistant' } => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role,
      text: m.parts.map((p) => (p.type === 'text' && !parseAttachment(p.text) ? (m.role === 'assistant' ? stripThink(p.text) : p.text) : '')).join(''),
    }));
  const exportFilename = thread.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'coach';

  const finishMock = async (text: string) => {
    const fresh = await getThread(thread.id);
    setSummary(fresh?.summary ?? text);
    setSummaryOpen(true);
    setMockOpen(false);
    onSaved?.();
  };

  const tokens = estimateTokens(instructions.length + messages.reduce((n, m) => n + messageText(m).length, 0));

  return (
    <div
      className="flex flex-col flex-1 min-h-0"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        attach(e.dataTransfer.files);
      }}
    >
      <div className="bg-card md:border-x border-b border-border px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="font-medium">{presetLabel(preset)}</span>
        {job && <span className="text-muted-foreground truncate">{`Job: ${job.company} - ${job.role}`}</span>}
        <label className="flex items-center gap-2 text-muted-foreground">
          <input type="checkbox" checked={includeProfile} onChange={(e) => void toggleProfile(e.target.checked)} />
          Include my profile
        </label>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="ml-auto px-3 py-1.5 text-xs rounded-lg bg-secondary text-secondary-foreground border border-border hover:bg-accent transition-colors"
        >
          Export prompt
        </button>
        <button
          type="button"
          onClick={() => setMockOpen((o) => !o)}
          aria-pressed={mockOpen}
          className="px-3 py-1.5 text-xs rounded-lg bg-secondary text-secondary-foreground border border-border hover:bg-accent transition-colors"
        >
          Mock interview
        </button>
        {summary && (
          <details open={summaryOpen} onToggle={(e) => setSummaryOpen(e.currentTarget.open)} className="w-full">
            <summary className="cursor-pointer text-xs text-muted-foreground">Mock interview summary</summary>
            <div className="mt-2 max-h-64 overflow-y-auto">
              <Markdown>{summary}</Markdown>
            </div>
          </details>
        )}
      </div>
      {!mockOpen && (
        <CoachSettingsBar
          settings={settings}
          onChange={(s) => void changeSettings(s)}
          projects={profile.projects}
          defend={preset === DEFEND_PRESET}
          collapsed={messages.length > 0}
        />
      )}
      <ExportPromptDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        promptText={buildExportPrompt(promptArgs)}
        transcriptText={buildTranscript(exportTranscript, thread.title)}
        filenameBase={exportFilename}
      />
      {mockOpen ? (
        <div className="flex-1 overflow-y-auto bg-background md:border-x border-border">
          <MockInterview thread={{ ...thread, preset, includeProfile, messages, summary }} onFinished={(s) => void finishMock(s)} onClose={() => setMockOpen(false)} />
        </div>
      ) : (
        <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto p-4 md:p-6 bg-background md:border-x border-border space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center min-h-full gap-4 text-center">
              <p className="text-sm text-muted-foreground">
                {preset === DEFEND_PRESET ? 'Choose a project above, then start the defence.' : 'Pick a focus for this chat, or just start typing.'}
              </p>
              {preset === DEFEND_PRESET && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send('Begin the session. Ask your first question.')}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Start defence
                </button>
              )}
              <div className="grid gap-2 sm:grid-cols-2 w-full max-w-2xl" role="group" aria-label="Presets">
                {COACH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void choosePreset(p.id)}
                    aria-pressed={p.id === preset}
                    className={cn(
                      'text-left bg-card border rounded-xl shadow-sm px-4 py-3 hover:bg-secondary transition-colors',
                      p.id === preset ? 'border-primary' : 'border-border',
                    )}
                  >
                    <span className="block text-sm font-medium">{p.label}</span>
                    <span className="block text-xs text-muted-foreground">{p.description}</span>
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
              onToolDecide={(tool, toolCallId, output) =>
                void Promise.resolve(addToolOutput({ tool, toolCallId, output: output as never })).then(() => setDecisionTick((t) => t + 1))
              }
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
      )}
      <PromptBar
        status={status}
        onSend={(t) => void send(t)}
        onStop={() => void stop()}
        tokens={tokens}
        disabled={mockOpen}
        attachments={attachments}
        onAttach={attach}
        onMentionJob={mentionJob}
        onRemoveAttachment={(id) => setAttachments((list) => list.filter((a) => a.id !== id))}
      />
    </div>
  );
}
