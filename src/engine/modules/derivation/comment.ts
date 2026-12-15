/**
 * Comments on a derivation (web only, not in the desktop program): free text the student
 * writes under the derivation, saved in the problem's work record.
 *
 * The field has no name in the record schema, so the readable work file writes it as
 * `tag-k:`. The desktop program ignores (and drops) a field whose name it does not know,
 * so a named field would no longer match the file's digest there, and the desktop would
 * refuse the file. A `tag-k` field it keeps, so exported work still loads in the desktop.
 *
 * A record is one line, so line breaks are written `\n` (and a backslash `\\`).
 */

/** The comment's one-character tag in a work record. */
export const COMMENT_TAG = 'k';

/** The comment as a record value: line breaks as `\n`, backslashes doubled. */
export function encodeComment(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

/** The comment from its record value (encodeComment undone). */
export function decodeComment(value: string): string {
  return value.replace(/\\(\\|n)/g, (_, c: string) => (c === 'n' ? '\n' : '\\'));
}
