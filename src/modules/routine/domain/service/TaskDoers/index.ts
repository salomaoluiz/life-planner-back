import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { PeriodResult } from '@routine/domain/service/TaskCompletion';
import { HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';

export interface DoerCount {
  count: number;
  // Null when the mark has no person (a deleted account): the API names it "Former member".
  userId: null | string;
}

// Spec 182 FR 16-17: who did the DONE marks whose due date is inside the period (and on or after the count-from day), and how many
// of them were done in someone else's place (a stored turn that is not the person who did it). Ordered by count, then id.
export function doers(input: {
  marks: Pick<RoutineTaskMarkEntity, 'doneById' | 'dueDate' | 'status' | 'turnUserId'>[];
  period: Pick<PeriodResult, 'from' | 'to'>;
  window: Pick<HistoryWindow, 'countFrom'>;
}): { coveredCount: number; doers: DoerCount[] } {
  const { marks, period, window } = input;
  const counted = marks.filter(
    (mark) =>
      mark.status === RoutineMarkStatus.DONE &&
      mark.dueDate >= period.from &&
      mark.dueDate >= window.countFrom &&
      mark.dueDate <= period.to,
  );
  const counts = new Map<null | string, number>();

  for (const mark of counted) {
    counts.set(mark.doneById, (counts.get(mark.doneById) ?? 0) + 1);
  }

  return {
    coveredCount: counted.filter(
      (mark) => mark.turnUserId !== null && mark.turnUserId !== mark.doneById,
    ).length,
    doers: [...counts.entries()]
      .map(([userId, count]) => ({ count, userId }))
      .sort(
        (left, right) =>
          right.count - left.count || (left.userId ?? '￿').localeCompare(right.userId ?? '￿'),
      ),
  };
}
