import { Inject } from '@nestjs/common';

import { FreezeGoalMonthsInput, FreezeGoalMonthsSchema } from '@finance/application/dto/GoalJob';
import { dayBefore, GoalFiguresService } from '@finance/application/service/GoalFigures';
import { viewsOfSources } from '@finance/application/service/GoalState';
import { IFinanceGoalRepository, IFinanceInboxRepository } from '@finance/domain/repository';
import { lastDayOfMonth } from '@finance/domain/service/RecurrenceSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 168 FR 20, 23: freezes `came_in` of every past month still open (the previous one, normally) and deletes the OPEN
// items of past months (the amount moves into the new month's calculation). Idempotent: a frozen month is never written
// again and a second run finds nothing to delete. Returns the months frozen.
export class FreezeGoalMonthsUseCase implements UseCaseWithParams<FreezeGoalMonthsInput, number> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject('IFinanceInboxRepository') private readonly inboxRepository: IFinanceInboxRepository,
    @Inject(GoalFiguresService) private readonly figuresService: GoalFiguresService,
  ) {}

  async execute(params: FreezeGoalMonthsInput): Promise<number> {
    const input = validate(FreezeGoalMonthsSchema, params);
    const currentMonth = input.today.slice(0, 7);
    const rows = await this.goalRepository.findUnfrozenGoalMonths(currentMonth, input.goalIds);
    let frozen = 0;

    if (rows.length > 0) {
      const goals = await this.goalRepository.findGoalsByIds([
        ...new Set(rows.map((row) => row.goalId)),
      ]);

      for (const month of [...new Set(rows.map((row) => row.month))].sort()) {
        const start = `${month}-01`;
        const startDay = dayBefore(start);
        const monthGoals = goals.filter((goal) =>
          rows.some((row) => row.month === month && row.goalId === goal.id),
        );
        const sources = monthGoals.flatMap((goal) => goal.sources);
        const figures = await this.figuresService.load(
          {
            accountIds: sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
            assetIds: sources.flatMap((source) => (source.assetId ? [source.assetId] : [])),
            sinceStartAccountIds: sources.flatMap((source) =>
              source.accountId && source.mode === 'SINCE_START' ? [source.accountId] : [],
            ),
          },
          { dates: [startDay], from: start, to: lastDayOfMonth(start), today: input.today },
        );

        for (const goal of monthGoals) {
          const cameIn = viewsOfSources(goal, figures, { startDay, today: startDay }).reduce(
            (sum, { figure }) => sum + figure.cameIn,
            0,
          );

          await this.goalRepository.freezeGoalMonth({ cameIn, goalId: goal.id, month });
          frozen += 1;
        }
      }
    }

    await this.inboxRepository.deleteOpenGoalItemsBefore(`${currentMonth}-01`, input.goalIds);

    return frozen;
  }
}
