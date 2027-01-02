import { RoutineMarkStatus } from '@routine/domain/enum';

export type GoalTransitionValue = 'MARK_DONE' | 'NONE' | 'UNDO_DONE';

// Spec 191 FR 11-12: reaching the goal marks the day done (unless done or skipped already); falling below it undoes a DONE mark.
function goalTransition(input: {
  after: number;
  before: number;
  goal: number;
  mark: { status: RoutineMarkStatus } | null;
}): GoalTransitionValue {
  const { after, goal, mark } = input;

  if (after >= goal && mark === null) {
    return 'MARK_DONE';
  }

  if (after < goal && mark?.status === RoutineMarkStatus.DONE) {
    return 'UNDO_DONE';
  }

  return 'NONE';
}

export const GoalTransition = { goalTransition };
