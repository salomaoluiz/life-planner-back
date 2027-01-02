import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { COMMENT_DAYS_AHEAD, RoutineFrequencyKind } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { isDueOn } from '@routine/domain/service/RoutineSchedule';

// Spec 190 FR 2-4: can the date take a new comment? The occurrence is not a row, so it is the schedule (a due day, or the open
// date of a FROM_LAST_DONE task) up to 182 days ahead, or a date that already has a mark or comments.
export function isCommentable(input: {
  countFrom?: string;
  dueDate: string;
  floatingOpenDate?: null | string;
  hasComments: boolean;
  hasMark: boolean;
  task: RoutineTaskEntity;
  today: string;
}): boolean {
  const { dueDate, task, today } = input;

  if (input.hasMark || input.hasComments) {
    return true;
  }

  if (dueDate > addDays(today, COMMENT_DAYS_AHEAD)) {
    return false;
  }

  if (input.countFrom !== undefined && dueDate < input.countFrom) {
    return false;
  }

  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return dueDate === today;
  }

  if (input.floatingOpenDate !== undefined && input.floatingOpenDate !== null) {
    return dueDate === input.floatingOpenDate;
  }

  return isDueOn(task, dueDate);
}

export const CommentOccurrence = { isCommentable };
