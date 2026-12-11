import { CHECKLIST_DUE_SOON_DAYS, ChecklistState } from '@travel/domain/enum';

// Spec 155 FR 5 to 7. Dates are ISO days (YYYY-MM-DD); the deadline is never stored, it follows the trip start.
export interface DueInput {
  daysBefore: null | number;
  doneAt: Date | null;
  startDate: string;
  today: string;
}
export interface DueItem {
  dueDate: null | string;
  id: string;
  state: ChecklistState;
  title: string;
}

const DAY_MS = 86_400_000;

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
export function computeDue(input: DueInput): { dueDate: null | string; state: ChecklistState } {
  const dueDate = input.daysBefore === null ? null : addDays(input.startDate, -input.daysBefore);

  if (input.doneAt) {
    return { dueDate, state: ChecklistState.DONE };
  }
  if (dueDate === null) {
    return { dueDate, state: ChecklistState.NO_DEADLINE };
  }
  if (dueDate < input.today) {
    return { dueDate, state: ChecklistState.LATE };
  }
  if (dueDate <= addDays(input.today, CHECKLIST_DUE_SOON_DAYS)) {
    return { dueDate, state: ChecklistState.DUE_SOON };
  }

  return { dueDate, state: ChecklistState.ON_TIME };
}

const RANK: Record<ChecklistState, number> = {
  [ChecklistState.DONE]: 3,
  [ChecklistState.DUE_SOON]: 1,
  [ChecklistState.LATE]: 0,
  [ChecklistState.NO_DEADLINE]: 2,
  [ChecklistState.ON_TIME]: 1,
};

// FR 7: pending first (by deadline, no deadline last, then title, then id); done by `doneAt` descending.
export function compareChecklistItems<T extends { doneAt?: Date | null } & DueItem>(
  a: T,
  b: T,
): number {
  const aDone = a.state === ChecklistState.DONE;
  const bDone = b.state === ChecklistState.DONE;

  if (aDone !== bDone) {
    return aDone ? 1 : -1;
  }
  if (aDone && bDone) {
    const diff = (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0);

    return diff || a.id.localeCompare(b.id);
  }
  if (RANK[a.state] !== RANK[b.state]) {
    return RANK[a.state] - RANK[b.state];
  }
  if (a.dueDate !== b.dueDate && a.dueDate && b.dueDate) {
    return a.dueDate < b.dueDate ? -1 : 1;
  }

  return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
}
