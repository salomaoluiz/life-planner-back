import { RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

interface ScopeTask {
  frequency: TaskFrequency;
  scheduleMode: RoutineScheduleMode;
}

// Spec 185: a ONCE task is open until marked (older than the window) and a FROM_LAST_DONE task keeps its open date and its
// latest mark whatever their age; the 174 "older than the window" exception covers both.
export function isOpenOlderAllowed(task: ScopeTask): boolean {
  return (
    task.frequency.kind === RoutineFrequencyKind.ONCE ||
    task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE
  );
}
// Which tasks need every mark loaded (ONCE) and which need only their latest mark (FROM_LAST_DONE).
export function markScope(tasks: ({ id: string } & ScopeTask)[]): {
  floatingTaskIds: string[];
  onceTaskIds: string[];
} {
  return {
    floatingTaskIds: tasks
      .filter((task) => task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE)
      .map((task) => task.id),
    onceTaskIds: tasks
      .filter((task) => task.frequency.kind === RoutineFrequencyKind.ONCE)
      .map((task) => task.id),
  };
}
