import { Inject } from '@nestjs/common';

import { GoalScopeInput, GoalScopeSchema } from '@finance/application/dto/Goal';
import { loadGoal } from '@finance/application/service/GoalAccess';
import { IFinanceGoalRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 168 §4: removes the goal, its sources, its months and its items (cascade). Accounts, assets and the transfers
// and operations already recorded are never touched (G3 a).
export class DeleteGoalUseCase implements UseCaseWithParams<GoalScopeInput, void> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
  ) {}

  async execute(params: GoalScopeInput): Promise<void> {
    const input = validate(GoalScopeSchema, params);
    const goal = await loadGoal(this.goalRepository, input.accessibleOwners, input.id, true);

    await this.goalRepository.deleteGoal(goal.id);
  }
}
