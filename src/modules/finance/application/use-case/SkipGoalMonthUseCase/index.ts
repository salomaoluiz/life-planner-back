import { Inject } from '@nestjs/common';

import { SkipGoalMonthInput, SkipGoalMonthSchema } from '@finance/application/dto/GoalPanels';
import { GoalStateService } from '@finance/application/service/GoalState';
import { IFinanceGoalRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 168 FR 19, 23: the discard (skip) and the restore (undo) of a GOAL item mark the month row; the month's stored
// `needed` never changes. Undoing recalculates the goal (the amount may have moved with the inflows).
export class SkipGoalMonthUseCase implements UseCaseWithParams<SkipGoalMonthInput, void> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: SkipGoalMonthInput): Promise<void> {
    const input = validate(SkipGoalMonthSchema, params);

    await this.goalRepository.setGoalMonthSkipped(
      input.goalId,
      input.month.slice(0, 7),
      input.skipped,
    );

    if (!input.skipped) {
      const goal = await this.goalRepository.findGoalById(input.goalId);

      if (goal) {
        await this.stateService.sync(goal, input.today, input.locale);
      }
    }
  }
}
