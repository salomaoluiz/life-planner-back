import { Inject } from '@nestjs/common';

import { MarkLite } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineFrequencyKind } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { historyWindow, HistoryWindow } from '@routine/domain/service/TaskHistoryWindow';
import { OutcomeTask } from '@routine/domain/service/TaskOccurrenceOutcomes';
import { summarize, TaskSummary } from '@routine/domain/service/TaskHistoryStats';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface TasksHistorySummaryInput {
  archivedTasks: ArchivedTaskView[];
  clock: LocalClock;
  routine: Pick<RoutineEntity, 'archivedAt' | 'id'>;
  tasks: RoutineTaskEntity[];
  timeZone: string;
}

// Spec 182 FR 21-22: the streak and the 30 day rate of every task of a routine for the detail chips. ONE read of the marks (four
// scalar columns, every task of the routine, from the oldest lower bound) and the same pure composer as the history route.
// ONCE tasks have no numbers (null); archived tasks are frozen at their archive date.
export class GetTasksHistorySummaryUseCase implements UseCaseWithParams<
  TasksHistorySummaryInput,
  Map<string, null | TaskSummary>
> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(input: TasksHistorySummaryInput): Promise<Map<string, null | TaskSummary>> {
    const { archivedTasks, clock, routine, tasks, timeZone } = input;
    const entries: { archivedAt: Date | null; id: string; task: OutcomeTask }[] = [
      ...tasks.map((task) => ({ archivedAt: task.archivedAt, id: task.id, task })),
      ...archivedTasks.map((task) => ({ archivedAt: task.archivedAt, id: task.id, task })),
    ];
    const windows = new Map<string, HistoryWindow>();

    for (const entry of entries) {
      if (entry.task.frequency.kind !== RoutineFrequencyKind.ONCE) {
        windows.set(
          entry.id,
          historyWindow({
            archivedAt: entry.archivedAt,
            routineArchivedAt: routine.archivedAt,
            scheduleChangedOn: entry.task.scheduleChangedOn,
            startDate: entry.task.startDate,
            timeZone,
            today: clock.today,
          }),
        );
      }
    }

    const summaries = new Map<string, null | TaskSummary>(entries.map((entry) => [entry.id, null]));

    if (windows.size === 0) {
      return summaries;
    }

    const from = [...windows.values()].map((window) => window.lowerBound).sort()[0];
    const byTask = new Map<string, MarkLite[]>();

    for (const mark of await this.marks.findMarkSummaries({ from, routineId: routine.id })) {
      byTask.set(mark.taskId, [...(byTask.get(mark.taskId) ?? []), mark]);
    }

    for (const entry of entries) {
      const window = windows.get(entry.id);

      if (window) {
        summaries.set(
          entry.id,
          summarize({ clock, marks: byTask.get(entry.id) ?? [], task: entry.task, window }),
        );
      }
    }

    return summaries;
  }
}
