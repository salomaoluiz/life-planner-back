import { Inject } from '@nestjs/common';

import { GetRoutineInput, GetRoutineSchema } from '@routine/application/dto/Routine';
import { loadReadableRoutine } from '@routine/application/service/RoutineAccess';
import { CountMarksUseCase } from '@routine/application/use-case/CountMarksUseCase';
import { GetTasksHistorySummaryUseCase } from '@routine/application/use-case/GetTasksHistorySummaryUseCase';
import { RoutineSummaryView, toSummaryView } from '@routine/domain/entity/RoutineEntity';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { isMaintenance, MaintenanceState } from '@routine/domain/service/MaintenanceRule';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { TaskSummary } from '@routine/domain/service/TaskHistoryStats';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RoutineDetail {
  archivedTasks: ({ history: null | TaskSummary } & ArchivedTaskView)[];
  // Spec 174 FR 29: the marks a delete would take with it, on the routine and on each task.
  item: { markCount: number } & RoutineSummaryView;
  // Spec 185: `maintenance` stays the stored choice, `maintenanceState` the computed one (choice or default), `nextDueDate` the open date of a task counting from
  // the last time done (null for the others).
  tasks: ({
    history: null | TaskSummary;
    maintenanceState: MaintenanceState;
    markCount: number;
    nextDueDate: null | string;
  } & RoutineTaskEntity)[];
}

const ARCHIVED_TASKS_LIMIT = 50;
const PREVIEW_SIZE = 3;

// FR 23: tasks by name (accent and case insensitive, then id); the summary is derived from them (no extra query).
export class GetRoutineByIdUseCase implements UseCaseWithParams<GetRoutineInput, RoutineDetail> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    private readonly countMarks: CountMarksUseCase,
    private readonly summary: GetTasksHistorySummaryUseCase,
  ) {}

  async execute(params: GetRoutineInput): Promise<RoutineDetail> {
    const input = validate(GetRoutineSchema, params);
    const routine = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);
    const found = await this.routines.findTasksByRoutine(routine.id, ROUTINE_LIMITS.tasks);
    const tasks = [...found].sort(
      (a, b) => nameKey(a.name).localeCompare(nameKey(b.name)) || a.id.localeCompare(b.id),
    );
    const archivedTasks = await this.routines.findArchivedTasks(routine.id, ARCHIVED_TASKS_LIMIT);
    const markCounts = await this.countMarks.execute({ routineId: routine.id });
    // Spec 182: the streak and the 30 day rate of every task, ONE more read (the marks of the last 12 months).
    const history = await this.summary.execute({
      archivedTasks,
      clock: input.clock,
      routine,
      tasks,
      timeZone: input.timeZone,
    });
    const assigneeIds = [...new Set(tasks.flatMap((task) => task.assigneeIds))].sort();

    return {
      archivedTasks: archivedTasks.map((task) => ({
        ...task,
        history: history.get(task.id) ?? null,
      })),
      item: {
        ...toSummaryView(
          routine,
          {
            assigneeIds,
            taskCount: tasks.length,
            taskPreview: tasks.slice(0, PREVIEW_SIZE).map((task) => task.name),
          },
          input.accessibleOwners,
        ),
        markCount: markCounts.routine,
      },
      tasks: tasks.map((task) => ({
        ...task,
        history: history.get(task.id) ?? null,
        maintenanceState: isMaintenance(task),
        markCount: markCounts.tasks.get(task.id) ?? 0,
        nextDueDate: history.get(task.id)?.nextDueDate ?? null,
      })),
    };
  }
}
