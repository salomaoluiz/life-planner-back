import { Inject } from '@nestjs/common';

import { GoalScopeInput, GoalScopeSchema } from '@finance/application/dto/Goal';
import { loadGoal } from '@finance/application/service/GoalAccess';
import { GoalItemsGate } from '@finance/application/service/GoalItemsGate';
import { computeOverlaps } from '@finance/application/service/GoalOverlaps';
import { GoalStateService, GoalView } from '@finance/application/service/GoalState';
import {
  GOAL_EXTERNAL_SOURCE,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { addMonths } from '@finance/domain/service/FinancingSchedule';
import { PlanRow, planRows } from '@finance/domain/service/GoalPlan';
import { Overlap } from '@finance/domain/service/GoalSavings';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface GoalDetail {
  // The last 12 months, newest last (FR 23).
  months: GoalMonthView[];
  overlaps: Overlap[];
  plan: PlanRow[];
  view: GoalView;
}
export interface GoalMonthView {
  cameIn: number;
  month: string;
  needed: number;
  skipped: boolean;
}

// Spec 168 FR 11, 23, 26: one goal with its month history, the plan to the deadline and the overlap warnings.
export class GetGoalUseCase implements UseCaseWithParams<GoalScopeInput, GoalDetail> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
    @Inject(GoalItemsGate) private readonly gate: GoalItemsGate,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: GoalScopeInput): Promise<GoalDetail> {
    const input = validate(GoalScopeSchema, params);
    const found = await loadGoal(this.goalRepository, input.accessibleOwners, input.id, false);

    await this.gate.run([{ owner: found.owner, ownerId: found.ownerId }], input.today);

    const goal = (await this.goalRepository.findGoalById(found.id)) ?? found;
    const month = input.today.slice(0, 7);
    const [[view], rows, others, trips] = await Promise.all([
      this.stateService.load([goal], input.today),
      this.goalRepository.findGoalMonths([goal.id], addMonths(month, -11)),
      this.goalRepository.findGoalsByOwners([goal], 'ACTIVE'),
      this.external.tripGoals({ cards: false, owners: input.accessibleOwners, today: input.today }),
    ]);
    const past: GoalMonthView[] = rows
      .filter((row) => row.month < month)
      .map((row) => ({
        cameIn: row.cameIn ?? 0,
        month: row.month,
        needed: row.needed,
        skipped: row.skipped,
      }));

    return {
      months: [
        ...past,
        { cameIn: view.cameIn, month, needed: view.needed, skipped: view.skipped },
      ].slice(-12),
      overlaps: computeOverlaps(
        goal.sources,
        others.filter((other) => other.id !== goal.id),
        trips.sources,
      ),
      plan: planRows({
        deadlineMonth: goal.deadlineMonth,
        fromMonth: month,
        saved: view.saved,
        target: goal.target,
      }),
      view,
    };
  }
}
