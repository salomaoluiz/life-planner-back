export const SUGGESTION_LIMIT = 10;

export interface SuggestionCandidate {
  categoryId: string;
  date: string;
  descriptionKey: string;
  groupId: string;
}
export interface SuggestionInput {
  candidates: SuggestionCandidate[];
  limit?: number;
  linked: SuggestionLinked[];
}
export interface SuggestionLinked {
  categoryId: string;
  descriptionKey: string;
}

// Spec 187 FR 9: candidates that look like what is already linked. A candidate matches when its category equals the
// category of a linked row or its normalized description equals a linked key; the score counts the linked rows that
// share the category plus the ones that share the key. Order: score desc, date desc, group id.
export function rank(input: SuggestionInput): string[] {
  if (input.linked.length === 0) {
    return [];
  }

  const byCategory = new Map<string, number>();
  const byKey = new Map<string, number>();

  for (const row of input.linked) {
    byCategory.set(row.categoryId, (byCategory.get(row.categoryId) ?? 0) + 1);
    byKey.set(row.descriptionKey, (byKey.get(row.descriptionKey) ?? 0) + 1);
  }

  return input.candidates
    .map((candidate) => ({
      candidate,
      score:
        (byCategory.get(candidate.categoryId) ?? 0) + (byKey.get(candidate.descriptionKey) ?? 0),
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.date.localeCompare(a.candidate.date) ||
        a.candidate.groupId.localeCompare(b.candidate.groupId),
    )
    .slice(0, input.limit ?? SUGGESTION_LIMIT)
    .map((entry) => entry.candidate.groupId);
}
