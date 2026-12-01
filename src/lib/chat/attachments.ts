import { parseResumeFile } from '../parse';

export const ACCEPT = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp';

export const ATTACHMENT_PREFIX = '[Attachment: ';

const isPlainText = (name: string) => /\.(txt|md)$/i.test(name);

/** Reads a chat attachment as text on this device. PDFs without a text layer and images go through OCR. */
export async function attachmentText(file: File): Promise<string> {
  const text = isPlainText(file.name)
    ? await file.text()
    : (await parseResumeFile(file)).lines.map((l) => l.text).join('\n');
  if (!text.trim()) throw new Error(`No readable text found in ${file.name}.`);
  return text;
}

export function attachmentPart(name: string, text: string): { type: 'text'; text: string } {
  return { type: 'text', text: `${ATTACHMENT_PREFIX}${name}]\n${text}` };
}

/** Splits an attachment part back into its file name and text. */
export function parseAttachment(text: string): { name: string; text: string } | null {
  if (!text.startsWith(ATTACHMENT_PREFIX)) return null;
  const end = text.indexOf(']\n');
  if (end < 0) return null;
  return { name: text.slice(ATTACHMENT_PREFIX.length, end), text: text.slice(end + 2) };
}
