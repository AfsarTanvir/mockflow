/** An ILIKE pattern for "contains this text": `%` and `_` typed by a person mean themselves. */
export function likeContains(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}
