import type { LanguageModelUsage } from 'ai';
import { toast } from 'sonner';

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

export const KEY_USAGE_STORAGE_KEY = 'skilldb-key-usage';

export type KeyUsage = { month: string; requests: number; inputTokens: number; outputTokens: number; lastUsedAt: string };

const thisMonth = (now: Date) => now.toISOString().slice(0, 7);

/** Per-key counters for the current month; a key last used in an earlier month reads as unused. */
export function readKeyUsage(now = new Date()): Record<string, KeyUsage> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY_USAGE_STORAGE_KEY) ?? '{}') as Record<string, KeyUsage>;
    return Object.fromEntries(Object.entries(all).filter(([, u]) => u.month === thisMonth(now)));
  } catch {
    return {};
  }
}

/** Counts one call against a key. Returns true when this call pushed the key past `budget` tokens this month. */
export function recordKeyUsage(
  keyId: string,
  usage: Pick<LanguageModelUsage, 'inputTokens' | 'outputTokens'> | undefined,
  budget?: number,
  now = new Date(),
): boolean {
  if (!keyId) return false;
  try {
    const all = readKeyUsage(now);
    const cur = all[keyId] ?? { month: thisMonth(now), requests: 0, inputTokens: 0, outputTokens: 0, lastUsedAt: '' };
    const before = cur.inputTokens + cur.outputTokens;
    const next = {
      month: thisMonth(now),
      requests: cur.requests + 1,
      inputTokens: cur.inputTokens + (usage?.inputTokens ?? 0),
      outputTokens: cur.outputTokens + (usage?.outputTokens ?? 0),
      lastUsedAt: now.toISOString(),
    };
    all[keyId] = next;
    localStorage.setItem(KEY_USAGE_STORAGE_KEY, JSON.stringify(all));
    const crossed = !!budget && before < budget && next.inputTokens + next.outputTokens >= budget;
    if (crossed) toast.warning('A key passed your monthly token budget. Calls still go through; see Settings > Providers & Keys.');
    return crossed;
  } catch {
    return false;
  }
}
