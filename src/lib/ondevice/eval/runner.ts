import { generateText, type LanguageModel } from 'ai';
import { z } from 'zod';
import { extractedProfileSchema } from '../../ai/schemas';
import { getPrompt } from '../../ai/prompts';
import { evalCases, type EvalCase } from './fixtures';
import { proposeThresholds, scoreExtraction, summarize, type CaseResult, type Summary } from './score';

const MAX_ATTEMPTS = 2;

export type EvalRun = {
  model: string;
  startedAt: string;
  loadMs: number;
  loaded: boolean;
  results: CaseResult[];
  summary: Summary;
  proposed: ReturnType<typeof proposeThresholds>;
};

export type RunEvalOptions = {
  /** Model id, recorded in the run. */
  model: string;
  /** Optional warm-up or download step. Its time is included in loadMs. */
  loadModel?: () => Promise<void>;
  /** Builds the language model. Called once, after loadModel. */
  modelFactory: () => Promise<LanguageModel>;
  cases?: EvalCase[];
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
};

const schemaSkeleton = JSON.stringify(z.toJSONSchema(extractedProfileSchema), null, 2);

function buildPrompt(text: string): string {
  return `
  An applicant has provided their resume or LinkedIn profile text.
  Parse this raw text and extract their detailed profile data into a strict JSON format.
  Extract absolutely everything found in the Raw Text.

  Raw Text to Parse:
  """
  ${text}
  """

  Please generate EXACTLY the following JSON structure. Do not output anything other than valid JSON.
  Ensure arrays are used as specified. Fill in what you can find, and leave missing string fields as "" and arrays as [].

  JSON Schema:
  ${schemaSkeleton}
  `;
}

/** Pulls a JSON value out of raw model text, tolerating prose or code fences around it. */
function parseJson(raw: string): { ok: true; value: unknown } | { ok: false } {
  const trimmed = raw.trim();
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return { ok: false };
    try {
      return { ok: true, value: JSON.parse(trimmed.slice(start, end + 1)) };
    } catch {
      return { ok: false };
    }
  }
}

async function runCase(model: LanguageModel, c: EvalCase, signal?: AbortSignal): Promise<CaseResult> {
  const system = getPrompt('extract');
  const prompt = buildPrompt(c.text);
  const started = performance.now();
  let attempts = 0;
  let outputTokens = 0;
  let raw = '';
  let error: string | undefined;
  let validJson = false;
  let schemaValid = false;
  let accuracy = 0;
  let fields: Record<string, boolean> | undefined;

  while (attempts < MAX_ATTEMPTS && !schemaValid) {
    attempts++;
    try {
      const result = await generateText({ model, system, prompt, temperature: 0.1, abortSignal: signal });
      raw = result.text;
      outputTokens += result.usage?.outputTokens ?? 0;
      error = undefined;
    } catch (e) {
      if (signal?.aborted) throw e;
      error = e instanceof Error ? e.message : String(e);
      raw = '';
      continue;
    }

    const parsed = parseJson(raw);
    validJson = parsed.ok;
    if (!parsed.ok) continue;
    const check = extractedProfileSchema.safeParse(parsed.value);
    schemaValid = check.success;
    if (check.success) {
      const scored = scoreExtraction(c.expected, check.data);
      accuracy = scored.accuracy;
      fields = scored.fields;
    }
  }

  const ms = performance.now() - started;
  return {
    id: c.id,
    validJson,
    schemaValid,
    accuracy,
    fields,
    ms,
    outputTokens,
    tokensPerSecond: ms > 0 && outputTokens > 0 ? outputTokens / (ms / 1000) : 0,
    attempts,
    raw,
    error: schemaValid ? undefined : error ?? (validJson ? 'output failed schema' : 'output is not valid JSON'),
  };
}

export async function runEval(opts: RunEvalOptions): Promise<EvalRun> {
  const cases = opts.cases ?? evalCases();
  const startedAt = new Date().toISOString();
  const loadStart = performance.now();
  let loaded = false;
  let model: LanguageModel | undefined;
  let loadError: string | undefined;
  try {
    await opts.loadModel?.();
    model = await opts.modelFactory();
    loaded = true;
  } catch (e) {
    loadError = `model failed to load: ${e instanceof Error ? e.message : String(e)}`;
  }
  const loadMs = performance.now() - loadStart;

  const results: CaseResult[] = [];
  for (const [i, c] of cases.entries()) {
    if (opts.signal?.aborted) throw new DOMException('Eval cancelled', 'AbortError');
    if (!model) {
      results.push({ id: c.id, validJson: false, schemaValid: false, accuracy: 0, ms: 0, outputTokens: 0, tokensPerSecond: 0, attempts: 0, raw: '', error: loadError });
    } else {
      results.push(await runCase(model, c, opts.signal));
    }
    opts.onProgress?.(i + 1, cases.length);
  }

  const summary = summarize(results, { ms: loadMs, loaded });
  return { model: opts.model, startedAt, loadMs, loaded, results, summary, proposed: proposeThresholds(summary) };
}
