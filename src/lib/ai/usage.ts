import type { LanguageModelUsage } from 'ai';

export const USAGE_STORAGE_KEY = 'skilldb-usage';

export type UsageTotals = Record<string, { inputTokens: number; outputTokens: number }>;

export function readUsage(): UsageTotals {
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UsageTotals) : {};
  } catch {
    return {};
  }
}

export function recordUsage(
  provider: string,
  model: string,
  usage: Pick<LanguageModelUsage, 'inputTokens' | 'outputTokens'> | undefined,
): void {
  try {
    const totals = readUsage();
    const key = `${provider}:${model}`;
    const current = totals[key] ?? { inputTokens: 0, outputTokens: 0 };
    totals[key] = {
      inputTokens: current.inputTokens + (usage?.inputTokens ?? 0),
      outputTokens: current.outputTokens + (usage?.outputTokens ?? 0),
    };
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(totals));
  } catch {
    // Usage tracking must never break an AI call.
  }
}
