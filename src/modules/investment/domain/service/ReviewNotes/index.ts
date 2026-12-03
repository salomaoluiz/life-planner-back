// Spec 141 FR 15: the same rules as the finance notes (059), kept here because modules never depend on each other.
export const REVIEW_NOTE_MAX = 1000;

export function normalizeReviewNote(value: null | string | undefined): null | string {
  const trimmed = value?.trim() ?? '';

  return trimmed.length > 0 ? trimmed : null;
}
