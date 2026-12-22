import { Inject } from '@nestjs/common';

import { SyncGoalItemsInput, SyncGoalItemsSchema } from '@finance/application/dto/Goal';
import { GoalStateService } from '@finance/application/service/GoalState';
import { IFinanceGoalRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 168 FR 17: recalculates the item of the current month of each goal (the caller's transaction): the transfer or
// operation recorded from the item, and the update or delete of one that touches a source. Automatic write: records no
// activity and never bumps the owner version by itself. Unknown ids are ignored.
export class SyncGoalItemsUseCase implements UseCaseWithParams<SyncGoalItemsInput, void> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: SyncGoalItemsInput): Promise<void> {
    const input = validate(SyncGoalItemsSchema, params);
    const goals = await this.goalRepository.findGoalsByIds([...new Set(input.goalIds)]);

    for (const goal of goals) {
      await this.stateService.sync(goal, input.today, input.locale);
    }
  }
}
