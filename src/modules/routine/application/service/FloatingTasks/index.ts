import { RoutineScheduleMode } from '@routine/domain/enum';
import { attach, AttachMark, FloatingCandidate } from '@routine/domain/service/FloatingSchedule';

// Spec 185: gives every FROM_LAST_DONE task its floating state, built from the marks the reader loaded (the latest mark per
// floating task is always among them). The other tasks come back untouched, and the same array when none is floating.
export function attachFloating<T extends { id: string } & FloatingCandidate>(
  tasks: T[],
  marks: ({ taskId: string } & AttachMark)[],
): T[] {
  if (!tasks.some((task) => task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE)) {
    return tasks;
  }

  const byTask = new Map<string, AttachMark[]>();

  for (const mark of marks) {
    byTask.set(mark.taskId, [...(byTask.get(mark.taskId) ?? []), mark]);
  }

  return tasks.map((task) => attach(task, byTask.get(task.id) ?? []));
}
