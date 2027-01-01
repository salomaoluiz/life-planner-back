import { Inject } from '@nestjs/common';

import {
  FindManagedRecurrencesByTasksInput,
  FindManagedRecurrencesByTasksSchema,
} from '@finance/application/dto/ManagedRecurrence';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import { RecurrenceStatus } from '@finance/domain/enum';
import { IFinanceRecurrenceRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 13, section 7: ONE indexed read of the plans of the tasks on screen. Per task the ACTIVE series wins, else the
// latest ENDED one; a task without a plan has no entry. No query for an empty list.
export class FindManagedRecurrencesByTasksUseCase implements UseCaseWithParams<
  FindManagedRecurrencesByTasksInput,
  Map<string, RecurrenceEntity>
> {
  constructor(
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(
    params: FindManagedRecurrencesByTasksInput,
  ): Promise<Map<string, RecurrenceEntity>> {
    const input = validate(FindManagedRecurrencesByTasksSchema, params);
    const byTask = new Map<string, RecurrenceEntity>();

    if (input.taskIds.length === 0) {
      return byTask;
    }

    // Newest first: the first ENDED one seen is the latest, an ACTIVE one replaces any ENDED.
    for (const series of await this.recurrenceRepository.findManagedByTaskIds(input.taskIds)) {
      const taskId = series.routineTaskId;

      if (taskId === null) {
        continue;
      }

      const current = byTask.get(taskId);

      if (
        !current ||
        (current.status !== RecurrenceStatus.ACTIVE && series.status === RecurrenceStatus.ACTIVE)
      ) {
        byTask.set(taskId, series);
      }
    }

    return byTask;
  }
}
