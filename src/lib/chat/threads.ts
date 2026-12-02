import type { UIMessage } from 'ai';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db';
import type { CoachSettings } from './coachMode';

/** One Coach conversation. Messages live inline: threads are small and always loaded whole. */
export type Thread = {
  id: string;
  title: string;
  /** PromptId from src/lib/ai/prompts.ts used as the system prompt. */
  preset: string;
  pinned: boolean;
  /** Attach the profile summary to the system prompt. */
  includeProfile: boolean;
  messages: UIMessage[];
  /** Mock interview session summary (markdown), saved when a session ends. */
  summary?: string;
  /** Job this thread prepares for (job-specific prep, mock interview). */
  jobId?: string;
  /** Coach session settings (intensity, style, focus, project). Undefined for older threads. */
  settings?: CoachSettings;
  createdAt: string;
  updatedAt: string;
};

export function newThread(preset = 'coach', title = 'New chat'): Thread {
  const now = new Date().toISOString();
  return { id: uuidv4(), title, preset, pinned: false, includeProfile: true, messages: [], createdAt: now, updatedAt: now };
}

export async function createThread(preset?: string, title?: string): Promise<Thread> {
  const thread = newThread(preset, title);
  await db.threads.put(thread);
  return thread;
}

export const getThread = (id: string) => db.threads.get(id);

export async function updateThread(id: string, changes: Partial<Omit<Thread, 'id' | 'createdAt'>>): Promise<void> {
  await db.threads.update(id, { ...changes, updatedAt: new Date().toISOString() });
}

export const deleteThread = (id: string) => db.threads.delete(id);

/** Copy of a thread up to and including `messageId`. */
export async function branchThread(source: Thread, messageId: string): Promise<Thread> {
  const end = source.messages.findIndex((m) => m.id === messageId);
  const thread = { ...newThread(source.preset, `${source.title} (branch)`), includeProfile: source.includeProfile, messages: source.messages.slice(0, end + 1) };
  await db.threads.put(thread);
  return thread;
}

export const messageText = (m: UIMessage) =>
  m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('');

/** Pinned first, then most recent. Query matches title or any message text, case-insensitive. */
export async function listThreads(query = ''): Promise<Thread[]> {
  const q = query.trim().toLowerCase();
  const all = await db.threads.orderBy('updatedAt').reverse().toArray();
  const hits = q ? all.filter((t) => t.title.toLowerCase().includes(q) || t.messages.some((m) => messageText(m).toLowerCase().includes(q))) : all;
  return hits.sort((a, b) => Number(b.pinned) - Number(a.pinned));
}
