import { CHECKLIST_PREVIEW_LIMIT, ChecklistState } from '@travel/domain/enum';
import { compareChecklistItems, DueItem } from '@travel/domain/service/TripChecklistDue';

// Spec 155 FR 17, 21 and the `counts`/`nextDue` of the read. Items arrive with their computed state.
export interface ChecklistCounts {
  done: number;
  dueSoon: number;
  late: number;
  noDeadline: number;
  total: number;
}

export function summarize<T extends { doneAt?: Date | null } & DueItem>(
  items: T[],
): { counts: ChecklistCounts; nextDue: null | string; preview: T[] } {
  const ordered = [...items].sort(compareChecklistItems);
  const pending = ordered.filter((item) => item.state !== ChecklistState.DONE);
  function count(state: ChecklistState): number {
    return items.filter((item) => item.state === state).length;
  }
  const dates = pending.flatMap((item) => (item.dueDate ? [item.dueDate] : [])).sort();

  return {
    counts: {
      done: count(ChecklistState.DONE),
      dueSoon: count(ChecklistState.DUE_SOON),
      late: count(ChecklistState.LATE),
      noDeadline: count(ChecklistState.NO_DEADLINE),
      total: items.length,
    },
    nextDue: dates[0] ?? null,
    preview: pending.slice(0, CHECKLIST_PREVIEW_LIMIT),
  };
}
