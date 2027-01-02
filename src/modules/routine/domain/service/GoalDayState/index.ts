import { RoutineMarkStatus } from '@routine/domain/enum';

export type GoalDayStateValue = 'DONE' | 'EMPTY' | 'IN_PROGRESS' | 'PARTIAL' | 'SKIPPED';

// Spec 191 FR 14: a skip wins, then a reached goal (or a DONE mark); today and later are in progress; a past day with entries is
// partial, without entries empty (the client shows the 174/179 label).
function goalDayState(input: {
  dueDate: string;
  goal: number;
  mark: { status: RoutineMarkStatus } | null;
  today: string;
  total: number;
}): GoalDayStateValue {
  const { dueDate, goal, mark, today, total } = input;

  if (mark?.status === RoutineMarkStatus.SKIPPED) {
    return 'SKIPPED';
  }

  if (mark?.status === RoutineMarkStatus.DONE || total >= goal) {
    return 'DONE';
  }

  if (dueDate >= today) {
    return 'IN_PROGRESS';
  }

  return total > 0 ? 'PARTIAL' : 'EMPTY';
}

export const GoalDayState = { goalDayState };
