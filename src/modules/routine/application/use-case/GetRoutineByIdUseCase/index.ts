import { Inject } from '@nestjs/common';

import { GetRoutineInput, GetRoutineSchema } from '@routine/application/dto/Routine';
import { loadReadableRoutine } from '@routine/application/service/RoutineAccess';
import { RoutineSummaryView, toSummaryView } from '@routine/domain/entity/RoutineEntity';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RoutineDetail {
  archivedTasks: ArchivedTaskView[];
  item: RoutineSummaryView;
  tasks: RoutineTaskEntity[];
}

const ARCHIVED_TASKS_LIMIT = 50;
const PREVIEW_SIZE = 3;

// FR 23: tasks by name (accent and case insensitive, then id); the summary is derived from them (no extra query).
export class GetRoutineByIdUseCase implements UseCaseWithParams<GetRoutineInput, RoutineDetail> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: GetRoutineInput): Promise<RoutineDetail> {
    const input = validate(GetRoutineSchema, params);
    const routine = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);
    const found = await this.routines.findTasksByRoutine(routine.id, ROUTINE_LIMITS.tasks);
    const tasks = [...found].sort(
      (a, b) => nameKey(a.name).localeCompare(nameKey(b.name)) || a.id.localeCompare(b.id),
    );
    const archivedTasks = await this.routines.findArchivedTasks(routine.id, ARCHIVED_TASKS_LIMIT);
    const assigneeIds = [...new Set(tasks.flatMap((task) => task.assigneeIds))].sort();

    return {
      archivedTasks,
      item: toSummaryView(
        routine,
        {
          assigneeIds,
          taskCount: tasks.length,
          taskPreview: tasks.slice(0, PREVIEW_SIZE).map((task) => task.name),
        },
        input.accessibleOwners,
      ),
      tasks,
    };
  }
}
