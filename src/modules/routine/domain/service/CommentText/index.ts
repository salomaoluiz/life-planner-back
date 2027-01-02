import {
  COMMENT_EXCERPT_MAX,
  COMMENT_MAX_LENGTH,
  COMMENT_MAX_LINES,
} from '@routine/domain/enum';

// Spec 190 FR 5-7: the text of a comment. A mention is the token `@{<userId>}` and shows as `@` + the current name.
export type CommentTextReason = 'EMPTY' | 'TOO_LONG' | 'TOO_MANY_LINES';
export type CommentTextResult = { ok: false; reason: CommentTextReason } | { ok: true; text: string };

const FORMER_MEMBER = 'Ex-membro';
const TOKEN = /@\{([^{}\s]+)\}/g;

function codePoints(text: string): number {
  return Array.from(text).length;
}
export function parse(body: string): { mentions: string[]; tokens: string[] } {
  const tokens = Array.from(body.matchAll(TOKEN), (match) => match[1]);

  return { mentions: Array.from(new Set(tokens)), tokens };
}
// `@{id}` counts as `@` + the name (code points); an id without a known name counts as the former member label.
export function visibleLength(body: string, names: Record<string, null | string>): number {
  const visible = body.replace(TOKEN, (_all, id: string) => `@${names[id] ?? FORMER_MEMBER}`);

  return codePoints(visible);
}
export function validate(
  body: string,
  names: Record<string, null | string>,
): CommentTextResult {
  const text = body.trim();

  if (text === '') {
    return { ok: false, reason: 'EMPTY' };
  }

  if (text.split(/\r\n|\r|\n/).length > COMMENT_MAX_LINES) {
    return { ok: false, reason: 'TOO_MANY_LINES' };
  }

  if (visibleLength(text, names) > COMMENT_MAX_LENGTH) {
    return { ok: false, reason: 'TOO_LONG' };
  }

  return { ok: true, text };
}
export function render(body: string, names: Record<string, null | string>): string {
  return body.replace(TOKEN, (_all, id: string) => `@${names[id] ?? FORMER_MEMBER}`);
}
export function excerpt(rendered: string, max: number = COMMENT_EXCERPT_MAX): string {
  const oneLine = rendered.replace(/\s+/g, ' ').trim();
  const chars = Array.from(oneLine);

  return chars.length > max ? `${chars.slice(0, max).join('')}…` : oneLine;
}

export const CommentText = { excerpt, parse, render, validate, visibleLength };
