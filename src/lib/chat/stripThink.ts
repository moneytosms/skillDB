/** Removes model reasoning from assistant text: closed think blocks, an unclosed trailing block (still streaming), and a leading orphan closer. */
export function stripThink(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .replace(/^[\s\S]*?<\/think>/i, '')
    .trimStart();
}
