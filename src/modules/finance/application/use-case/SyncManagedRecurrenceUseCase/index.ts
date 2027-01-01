import { Inject } from '@nestjs/common';

import {
  SyncManagedRecurrenceInput,
  SyncManagedRecurrenceSchema,
} from '@finance/application/dto/ManagedRecurrence';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { IFinanceRecurrenceRepository } from '@finance/domain/repository';
import { positionFor } from '@finance/domain/service/ManagedSeriesPosition';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 11: writes the open position of the ACTIVE series of a task in place (one UPDATE, stable id). The position is a
// pure function of the task and the real rows (`ManagedSeriesPosition`), so a task without an active plan is a no-op.
export class SyncManagedRecurrenceUseCase implements UseCaseWithParams<
  SyncManagedRecurrenceInput,
  void
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(params: SyncManagedRecurrenceInput): Promise<void> {
    const input = validate(SyncManagedRecurrenceSchema, params);
    const series = await this.recurrenceRepository.findActiveManagedByTaskId(input.taskId);

    if (!series) {
      return;
    }

    const position = positionFor({
      highestRealNumber: (await this.recurrenceRepository.findRealStats(series.id)).highestNumber,
      mode: input.schedule.mode,
      openDate: input.schedule.openDate,
      rule: input.rule,
      skippedNumbers: series.skippedNumbers,
      taskEndDate: input.schedule.taskEndDate,
      taskStartDate: input.schedule.taskStartDate,
    });

    await this.recurrenceRepository.updateManaged({
      id: series.id,
      patch: {
        endDate: input.schedule.taskEndDate,
        firstNumber: position.firstNumber,
        frequency: input.rule,
        lastGeneratedNumber: position.lastGeneratedNumber,
        nextOccurrenceDate: position.nextOccurrenceDate,
        skippedNumbers: position.skippedNumbers,
        startDate: position.startDate,
      },
    });
    this.materializationGate.invalidate([series.ownerId]);
  }
}
