import { Inject } from '@nestjs/common';

import { GoalItemPanelsInput, GoalItemPanelsSchema } from '@finance/application/dto/GoalPanels';
import { GoalStateService } from '@finance/application/service/GoalState';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceGoalRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalItemPanel {
  cameIn: number;
  color: null | string;
  icon: null | string;
  id: string;
  month: string;
  name: string;
  needed: number;
  sources: { id: string; kind: 'ACCOUNT' | 'ASSET'; name: string }[];
}

// Spec 168 §7: the numbers of the record panel of the GOAL items of the inbox (amount of the month, what came in and
// the sources the "Guardar em" toggle lists). Goals the caller cannot read are left out.
export class GetGoalItemPanelsUseCase implements UseCaseWithParams<
  GoalItemPanelsInput,
  GoalItemPanel[]
> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: GoalItemPanelsInput): Promise<GoalItemPanel[]> {
    const input = validate(GoalItemPanelsSchema, params);
    const goals = (await this.goalRepository.findGoalsByIds([...new Set(input.goalIds)])).filter(
      (goal) => hasOwnerAccess(input.accessibleOwners, goal),
    );
    const views = await this.stateService.load(goals, input.today);

    return views.map((view) => ({
      cameIn: view.cameIn,
      color: view.goal.color,
      icon: view.goal.icon,
      id: view.goal.id,
      month: view.month,
      name: view.goal.name,
      needed: view.needed,
      sources: view.sources.map((source) => ({
        id: (source.accountId ?? source.assetId) as string,
        kind: source.kind,
        name: source.name,
      })),
    }));
  }
}
