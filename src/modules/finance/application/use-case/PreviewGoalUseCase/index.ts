import { ForbiddenException, Inject } from '@nestjs/common';

import { PreviewGoalInput, PreviewGoalSchema } from '@finance/application/dto/Goal';
import { loadGoal } from '@finance/application/service/GoalAccess';
import {
  dayBefore,
  GoalFiguresService,
  SourceSpec,
  viewSource,
} from '@finance/application/service/GoalFigures';
import { computeOverlaps } from '@finance/application/service/GoalOverlaps';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  GOAL_EXTERNAL_SOURCE,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { neededOf, PlanRow, planRows } from '@finance/domain/service/GoalPlan';
import { defaultModeOf, Overlap, savedOf } from '@finance/domain/service/GoalSavings';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { monthsLeftBetween } from '@shared/domain/service/SavingsMath';
import { validate } from '@shared/infra/validation';

export interface GoalPreview {
  counted: {
    archived: boolean;
    counted: number;
    id: string;
    kind: 'ACCOUNT' | 'ASSET';
    name: string;
    rateMissing: boolean;
    value: number;
  }[];
  left: number;
  monthsLeft: number;
  neededThisMonth: number;
  overlaps: Overlap[];
  plan: PlanRow[];
  saved: number;
}

// Spec 168 FR 11, 27: the plan of a form that is not saved yet (and of an edit: `goalId`). Writes nothing. A new
// `SINCE_START` source counts 0 (its baseline is the balance now); a source that stays keeps its baseline.
export class PreviewGoalUseCase implements UseCaseWithParams<PreviewGoalInput, GoalPreview> {
  constructor(
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
    @Inject(GoalFiguresService) private readonly figuresService: GoalFiguresService,
  ) {}

  async execute(params: PreviewGoalInput): Promise<GoalPreview> {
    const input = validate(PreviewGoalSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    const existing = input.goalId
      ? await loadGoal(this.goalRepository, input.accessibleOwners, input.goalId, false)
      : undefined;
    const month = input.today.slice(0, 7);
    const startDay = dayBefore(`${month}-01`);
    const figures = await this.figuresService.load(
      {
        accountIds: input.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
        assetIds: input.sources.flatMap((source) => (source.assetId ? [source.assetId] : [])),
        sinceStartAccountIds: [],
      },
      { dates: [input.today, startDay], from: input.today, to: input.today, today: input.today },
    );
    const days = { startDay, today: input.today };
    const accountIds = new Set(
      input.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
    );
    const specs: SourceSpec[] = input.sources.map((source) => {
      const old = existing?.sources.find((item) =>
        source.kind === 'ACCOUNT'
          ? item.accountId === source.accountId
          : item.assetId === source.assetId,
      );
      const account = source.accountId ? figures.accounts.get(source.accountId) : undefined;
      const mode =
        source.kind === 'ASSET'
          ? 'WHOLE_BALANCE'
          : (source.mode ?? old?.mode ?? defaultModeOf(account?.type ?? 'CHECKING'));

      return {
        accountId: source.accountId ?? null,
        assetId: source.assetId ?? null,
        baseline: baselineOf(mode, old, account?.balances[input.today] ?? 0),
        cap: source.cap ?? null,
        kind: source.kind,
        mode,
      };
    });
    const views = specs.map((spec) => viewSource(spec, accountIds, figures, days));
    const saved = savedOf(views.map((view) => view.counted));
    // A new goal starts from what is saved now; an edit from the end of the previous month (FR 3, 9).
    const savedAtStart = existing
      ? savedOf(
          specs.map(
            (spec) => viewSource(spec, accountIds, figures, { startDay, today: startDay }).counted,
          ),
        )
      : saved;
    const [others, trips] = await Promise.all([
      this.goalRepository.findGoalsByOwners([target], 'ACTIVE'),
      this.external.tripGoals({ cards: false, owners: input.accessibleOwners, today: input.today }),
    ]);

    return {
      counted: views.map((view, index) => ({
        archived: view.archived,
        counted: view.counted,
        id: specs[index].accountId ?? specs[index].assetId ?? '',
        kind: specs[index].kind,
        name: view.name,
        rateMissing: view.rateMissing,
        value: view.value,
      })),
      left: Math.max(0, input.target - saved),
      monthsLeft: monthsLeftBetween(month, input.deadlineMonth),
      neededThisMonth: neededOf({
        deadlineMonth: input.deadlineMonth,
        month,
        savedAtStart,
        target: input.target,
      }),
      overlaps: computeOverlaps(
        specs,
        others.filter((goal) => goal.id !== input.goalId),
        trips.sources,
      ),
      plan: planRows({
        deadlineMonth: input.deadlineMonth,
        fromMonth: month,
        saved,
        target: input.target,
      }),
      saved,
    };
  }
}

function baselineOf(
  mode: string,
  old: { baseline?: null | number; mode?: string } | undefined,
  current: number,
): null | number {
  if (mode !== 'SINCE_START') {
    return null;
  }

  return old?.mode === 'SINCE_START' ? (old.baseline ?? null) : current;
}
