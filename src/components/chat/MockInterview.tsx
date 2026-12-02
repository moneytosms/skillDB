import { useEffect, useRef, useState } from 'react';
import type { Thread } from '../../lib/chat/threads';
import { updateThread } from '../../lib/chat/threads';
import { gradeAnswer, nextQuestion, summarize, type Rubric, type Turn } from '../../lib/ai/mockInterview';
import { aiErrorMessage, useAI } from '../../lib/ai/useAI';
import { Markdown } from './Markdown';

export type MockInterviewProps = {
  thread: Thread;
  /** Called after the session summary is saved on the thread (updateThread(thread.id, { summary })). */
  onFinished: (summary: string) => void;
  onClose: () => void;
};

const COUNTS = [3, 5, 8];
const LIMIT = 120;

const SCORE_LABELS: { key: keyof Rubric['scores']; label: string }[] = [
  { key: 'situation', label: 'Situation' },
  { key: 'task', label: 'Task' },
  { key: 'action', label: 'Action' },
  { key: 'result', label: 'Result' },
  { key: 'clarity', label: 'Clarity' },
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const buttonPrimary = 'px-3 py-2 text-sm rounded-md bg-primary text-primary-foreground disabled:opacity-50';
const buttonSecondary = 'px-3 py-2 text-sm rounded-md bg-secondary border border-border disabled:opacity-50';

type Problem = { message: string; error: boolean; retry: () => void };

export function MockInterview({ thread, onFinished, onClose }: MockInterviewProps) {
  const { run, stop, running } = useAI();
  const [step, setStep] = useState<'setup' | 'question' | 'summary'>('setup');
  const [target, setTarget] = useState('');
  const [total, setTotal] = useState(5);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [frozen, setFrozen] = useState(false);
  const [rubric, setRubric] = useState<Rubric | null>(null);
  const [summary, setSummary] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const finishedRef = useRef(false);
  const seqRef = useRef(0);

  const ticking = step === 'question' && !!question && !rubric && !frozen;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [ticking]);

  async function attempt<T>(fn: (signal: AbortSignal) => Promise<T>, retry: () => void): Promise<T | undefined> {
    // A newer call (or End session) supersedes this one; its late result is ignored.
    const seq = ++seqRef.current;
    setProblem(null);
    try {
      const result = await run(fn);
      if (seq !== seqRef.current) return undefined;
      if (result === undefined) setProblem({ message: 'Stopped.', error: false, retry });
      return result;
    } catch (err) {
      if (seq === seqRef.current) setProblem({ message: aiErrorMessage(err), error: true, retry });
      return undefined;
    }
  }

  async function loadQuestion(asked: string[]) {
    setQuestion('');
    setAnswer('');
    setRubric(null);
    setFrozen(false);
    setSeconds(0);
    const q = await attempt(
      (signal) => nextQuestion({ target, asked, includeProfile: thread.includeProfile, signal }),
      () => void loadQuestion(asked),
    );
    if (q) setQuestion(q);
  }

  async function submit() {
    setFrozen(true);
    const taken = seconds;
    const r = await attempt(
      (signal) => gradeAnswer({ question, answer, seconds: taken, includeProfile: thread.includeProfile, signal }),
      () => void submit(),
    );
    if (!r) {
      setFrozen(false);
      return;
    }
    setRubric(r);
    setTurns((prev) => [...prev, { question, answer, seconds: taken, rubric: r }]);
  }

  async function finish(done: Turn[]) {
    setStep('summary');
    const s = await attempt(
      (signal) => summarize({ target, turns: done, includeProfile: thread.includeProfile, signal }),
      () => void finish(done),
    );
    if (!s) return;
    await updateThread(thread.id, { summary: s });
    setSummary(s);
    if (!finishedRef.current) {
      finishedRef.current = true;
      onFinished(s);
    }
  }

  function start() {
    setTurns([]);
    setStep('question');
    void loadQuestion([]);
  }

  function next() {
    if (turns.length >= total) void finish(turns);
    else void loadQuestion(turns.map((t) => t.question));
  }

  function endSession() {
    stop();
    void finish(turns);
  }

  const problemBox = problem && (
    <div className={problem.error ? 'rounded-lg bg-destructive/10 border border-border p-3 text-sm' : 'rounded-lg bg-secondary border border-border p-3 text-sm'}>
      <p>{problem.message}</p>
      <button type="button" onClick={problem.retry} className={`${buttonSecondary} mt-2`}>
        Retry
      </button>
    </div>
  );

  if (step === 'setup') {
    return (
      <div className="p-6 max-w-xl mx-auto space-y-4">
        <h2 className="text-lg font-semibold">Mock interview</h2>
        <p className="text-sm text-muted-foreground">Answer behavioral questions one at a time and get STAR feedback after each answer.</p>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Role or company</span>
          <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Optional, e.g. Backend engineer at Acme" className="w-full px-3 py-2 text-sm" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Number of questions</span>
          <select value={total} onChange={(e) => setTotal(Number(e.target.value))} className="w-full px-3 py-2 text-sm">
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={start} className={buttonPrimary}>
            Start
          </button>
          <button type="button" onClick={onClose} className={buttonSecondary}>
            Back to chat
          </button>
        </div>
      </div>
    );
  }

  if (step === 'summary') {
    return (
      <div className="p-6 max-w-2xl mx-auto space-y-4">
        <h2 className="text-lg font-semibold">Session summary</h2>
        {running && (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span>Writing the summary...</span>
            <button type="button" onClick={stop} className={buttonSecondary}>
              Stop
            </button>
          </div>
        )}
        {problemBox}
        {summary && (
          <div className="bg-card border border-border rounded-xl shadow-sm p-4">
            <Markdown>{summary}</Markdown>
          </div>
        )}
        <button type="button" onClick={onClose} className={buttonSecondary}>
          Back to chat
        </button>
      </div>
    );
  }

  const number = rubric ? turns.length : turns.length + 1;
  const last = number >= total;

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          Question {number} of {total}
        </span>
        <button type="button" onClick={endSession} disabled={turns.length === 0} className={buttonSecondary}>
          End session
        </button>
      </div>

      {question ? (
        <div className="bg-card border border-border rounded-xl shadow-sm p-4 space-y-3">
          <p className="font-medium">{question}</p>
          <div className="flex items-center gap-3 text-sm">
            <span className="font-mono tabular-nums" aria-label="Time elapsed">
              {clock(seconds)}
            </span>
            <span className="text-muted-foreground">{seconds > LIMIT ? 'Over 2:00' : 'Aim for under 2:00'}</span>
          </div>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            readOnly={!!rubric}
            rows={8}
            placeholder="Type your answer"
            aria-label="Your answer"
            className="w-full px-3 py-2 text-sm"
          />
          {!rubric && (
            <div className="flex gap-2">
              <button type="button" onClick={() => void submit()} disabled={!answer.trim() || running} className={buttonPrimary}>
                Submit answer
              </button>
              {running && (
                <button type="button" onClick={stop} className={buttonSecondary}>
                  Stop
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        running && (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span>Preparing the question...</span>
            <button type="button" onClick={stop} className={buttonSecondary}>
              Stop
            </button>
          </div>
        )
      )}

      {problemBox}

      {rubric && (
        <div className="bg-card border border-border rounded-xl shadow-sm p-4 space-y-3">
          <ul className="space-y-2">
            {SCORE_LABELS.map(({ key, label }) => (
              <li key={key} className="flex items-center gap-3 text-sm">
                <span className="w-20">{label}</span>
                <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${(rubric.scores[key] / 5) * 100}%` }} />
                </div>
                <span className="w-12 text-right tabular-nums">{rubric.scores[key]} / 5</span>
              </li>
            ))}
          </ul>
          <p className="text-sm">{rubric.feedback}</p>
          <p className="text-sm">
            <span className="font-medium">Stronger answer:</span> {rubric.stronger}
          </p>
          <button type="button" onClick={next} className={buttonPrimary}>
            {last ? 'Finish' : 'Next question'}
          </button>
        </div>
      )}
    </div>
  );
}
