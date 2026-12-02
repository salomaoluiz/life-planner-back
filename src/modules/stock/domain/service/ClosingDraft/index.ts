export const CLOSING_STEPS = ['PRICES', 'NEW_ITEMS', 'EXPIRATIONS', 'PAYMENT'] as const;
export type ClosingStep = (typeof CLOSING_STEPS)[number];

// Spec 138 FR 10: what the wizard typed, opaque to the server beyond its row keys and step.
export interface ClosingDraft {
  [key: string]: unknown;
  rows?: Record<string, unknown>;
  step: ClosingStep;
  version: 1;
}
export interface ReconciledDraft {
  added: number;
  draft: ClosingDraft;
  removed: number;
}

// FR 12: the position of the draft step in the wizard, for the banners.
export function draftStepPosition(step: ClosingStep): { stepCount: number; stepIndex: number } {
  return { stepCount: CLOSING_STEPS.length, stepIndex: CLOSING_STEPS.indexOf(step) + 1 };
}

// FR 16: keys of rows no longer in the cart are dropped; rows only in the cart count as added.
export function reconcileDraft(draft: ClosingDraft, inCartRowIds: string[]): ReconciledDraft {
  const inCart = new Set(inCartRowIds);
  const kept = Object.entries(draft.rows ?? {}).filter(([rowId]) => inCart.has(rowId));
  const removed = Object.keys(draft.rows ?? {}).length - kept.length;
  const added = inCartRowIds.filter((rowId) => !(draft.rows && rowId in draft.rows)).length;

  return {
    added,
    draft: draft.rows ? { ...draft, rows: Object.fromEntries(kept) } : draft,
    removed,
  };
}
