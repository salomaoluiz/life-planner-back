import { Inject } from '@nestjs/common';

import {
  MaterializeGoalItemsInput,
  MaterializeGoalItemsSchema,
} from '@finance/application/dto/Goal';
import { GoalStateService } from '@finance/application/service/GoalState';
import { FreezeGoalMonthsUseCase } from '@finance/application/use-case/FreezeGoalMonthsUseCase';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { IFinanceGoalRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface MaterializeGoalItemsResult {
  created: number;
  // The owners that hold at least one active goal (the gate remembers the others as "no goals").
  ownerIds: string[];
}

// Spec 168 FR 14, 15, 17: the monthly job (no owners: every active goal) and the gated recalculation of reads (the
// readable owners). Freezes the past months, creates the month row and the item of the current month when due, and
// recalculates the open item from the inflows. Idempotent: a second run writes nothing. Records no activity.
export class MaterializeGoalItemsUseCase implements UseCaseWithParams<
  MaterializeGoalItemsInput,
  MaterializeGoalItemsResult
> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(FreezeGoalMonthsUseCase) private readonly freezeUseCase: FreezeGoalMonthsUseCase,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: MaterializeGoalItemsInput): Promise<MaterializeGoalItemsResult> {
    const input = validate(MaterializeGoalItemsSchema, params);
    const goals = input.owners
      ? await this.goalRepository.findGoalsByOwners(narrowOwners(input.owners), 'ACTIVE')
      : await this.goalRepository.findActiveGoals();
    const ownerIds = [...new Set(goals.map((goal) => goal.ownerId))];

    if (goals.length === 0) {
      return { created: 0, ownerIds };
    }

    await this.freezeUseCase.execute({
      goalIds: input.owners ? goals.map((goal) => goal.id) : undefined,
      today: input.today,
    });

    const views = await this.stateService.load(goals, input.today);
    let created = 0;

    await this.stateService.ensureRows(views);

    for (const view of views) {
      const item = await this.stateService.syncState(view);

      if (!view.item && item) {
        created += 1;
      }
    }

    return { created, ownerIds };
  }
}
