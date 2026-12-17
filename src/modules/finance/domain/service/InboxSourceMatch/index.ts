// Spec 165 FR 26: cards and accounts carry an id and a name; a match returns the id.
export interface InboxSourceCandidate {
  id: string;
  name: string;
}

// Accent- and case-insensitive, trimmed.
export function normalizeInboxText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

// FR 26: exact name match first, then a unique "contains" match (in either direction); null/undefined when none or
// ambiguous, so the caller keeps only `sourceText`.
export function matchSource(text: string, candidates: InboxSourceCandidate[]): string | undefined {
  const normalized = normalizeInboxText(text);

  if (!normalized) {
    return undefined;
  }

  const normalizedCandidates = candidates
    .map((candidate) => ({ id: candidate.id, name: normalizeInboxText(candidate.name) }))
    .filter((candidate) => candidate.name.length > 0);
  const exact = normalizedCandidates.find((candidate) => candidate.name === normalized);

  if (exact) {
    return exact.id;
  }

  const contained = normalizedCandidates.filter(
    (candidate) => candidate.name.includes(normalized) || normalized.includes(candidate.name),
  );

  return contained.length === 1 ? contained[0].id : undefined;
}
