/** Inline image bytes have separate model limits; they are not textual context. */
export function textContextSize(messages: { role: string; content: string; images?: string[] }[]): number {
  return JSON.stringify(messages.map(({ role, content }) => ({ role, content }))).length;
}
