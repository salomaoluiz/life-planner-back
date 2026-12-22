import { Inject } from '@nestjs/common';

import { GetGoalsInput, GetGoalsSchema } from '@finance/application/dto/Goal';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { GoalStateService, GoalView } from '@finance/application/service/GoalState';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxStatus } from '@finance/domain/enum';
import {
  GOAL_EXTERNAL_SOURCE,
  GoalTripCard,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalList {
  totals: GoalTotals;
  tripGoals: GoalTripCard[];
  views: GoalView[];
}
export interface GoalTotals {
  cameInThisMonth: number;
  leftThisMonth: number;
  neededThisMonth: number;
  openItems: number;
  saved: number;
  target: number;
}

const EMPTY_TOTALS: GoalTotals = {
  cameInThisMonth: 0,
  leftThisMonth: 0,
  neededThisMonth: 0,
  openItems: 0,
  saved: 0,
  target: 0,
};

// Spec 168 FR 25: the goals of the readable owners, the totals of the active ones and (ACTIVE only) the trip goals.
// The month figures only count goals that still ask for money this month (not done, overdue or without a source).
export class GetGoalsUseCase implements UseCaseWithParams<GetGoalsInput, GoalList> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
    @Inject(GoalItemsGate) private readonly gate: GoalItemsGate,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: GetGoalsInput): Promise<GoalList> {
    const input = validate(GetGoalsSchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return { totals: EMPTY_TOTALS, tripGoals: [], views: [] };
    }

    await this.gate.run(owners, input.today);

    const [goals, trips] = await Promise.all([
      this.goalRepository.findGoalsByOwners(owners, input.status),
      input.status === 'ACTIVE'
        ? this.external.tripGoals({ cards: true, owners, today: input.today })
        : Promise.resolve({ cards: [], sources: [] }),
    ]);
    const views = await this.stateService.load(goals, input.today);

    return {
      totals: input.status === 'ACTIVE' ? totalsOf(views) : EMPTY_TOTALS,
      tripGoals: trips.cards,
      views,
    };
  }
}

function totalsOf(views: GoalView[]): GoalTotals {
  const asking = views.filter((view) => ['AHEAD', 'BEHIND', 'ON_TRACK'].includes(view.state));

  return {
    cameInThisMonth: asking.reduce((sum, view) => sum + view.cameIn, 0),
    leftThisMonth: asking.reduce((sum, view) => sum + view.left, 0),
    neededThisMonth: asking.reduce((sum, view) => sum + view.needed, 0),
    openItems: views.filter((view) => view.item?.status === FinanceInboxStatus.OPEN).length,
    saved: views.reduce((sum, view) => sum + view.saved, 0),
    target: views.reduce((sum, view) => sum + view.goal.target, 0),
  };
}
