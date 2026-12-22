import { Inject } from '@nestjs/common';

import { UpdateGoalInput, UpdateGoalSchema } from '@finance/application/dto/Goal';
import {
  assertDeadline,
  assertGoalTargets,
  assertNameFree,
  goalError,
  loadGoal,
} from '@finance/application/service/GoalAccess';
import { GoalFiguresService } from '@finance/application/service/GoalFigures';
import { GoalStateService, GoalView } from '@finance/application/service/GoalState';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import {
  GOAL_EXTERNAL_SOURCE,
  GoalSourceWrite,
  IFinanceAccountRepository,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { defaultModeOf } from '@finance/domain/service/GoalSavings';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

type SourceRequest = NonNullable<UpdateGoalInput['sources']>[number];

function archivedAtOf(archived: boolean | undefined): Date | null | undefined {
  if (archived === undefined) {
    return undefined;
  }

  return archived ? new Date() : null;
}
function baselineAtOf(
  mode: string,
  keeps: boolean,
  existing: Date | null | undefined,
  now: Date,
): Date | null {
  if (mode !== 'SINCE_START') {
    return null;
  }

  return keeps ? (existing ?? now) : now;
}
function baselineKept(
  keeps: boolean,
  existing: null | number | undefined,
  current: number | undefined,
): number {
  return keeps ? (existing ?? 0) : (current ?? 0);
}
function sameSource(existing: GoalEntity['sources'][number], request: SourceRequest): boolean {
  return request.kind === 'ACCOUNT'
    ? existing.accountId === request.accountId
    : existing.assetId === request.assetId;
}

// Spec 168 FR 3: every field can change. A change of target, deadline or sources recalculates the amount of the current
// month from the saved value at the end of the previous month (stored in the same write) and the open item. A source
// that stays keeps its id and baseline; a source that becomes `SINCE_START` stores a new baseline; past months are kept.
export class UpdateGoalUseCase implements UseCaseWithParams<UpdateGoalInput, GoalView> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
    @Inject(GoalFiguresService) private readonly figuresService: GoalFiguresService,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: UpdateGoalInput): Promise<GoalView> {
    const input = validate(UpdateGoalSchema, params);
    const goal = await loadGoal(this.goalRepository, input.accessibleOwners, input.id, true);
    const reactivating = input.archived === false && goal.archivedAt !== null;

    if (input.sources !== undefined && input.sources.length === 0) {
      throw goalError('GOAL_SOURCES_REQUIRED', 'Choose where the money is kept');
    }
    if (input.deadlineMonth !== undefined && input.deadlineMonth !== goal.deadlineMonth) {
      assertDeadline(input.deadlineMonth, input.today);
    }
    if ((input.name !== undefined && input.name !== goal.name) || reactivating) {
      assertNameFree(
        await this.goalRepository.findGoalsByOwners([goal]),
        input.name ?? goal.name,
        goal.id,
      );
    }

    const originAccountId =
      input.originAccountId === undefined ? goal.originAccountId : input.originAccountId;

    if (input.sources !== undefined || input.originAccountId !== undefined) {
      await assertGoalTargets(
        { accounts: this.accountRepository, external: this.external },
        {
          accessibleOwners: input.accessibleOwners,
          keep: {
            accountIds: goal.sources.flatMap((source) =>
              source.accountId ? [source.accountId] : [],
            ),
            assetIds: goal.sources.flatMap((source) => (source.assetId ? [source.assetId] : [])),
          },
          originAccountId,
          owner: goal.owner,
          ownerId: goal.ownerId,
          sources:
            input.sources ??
            goal.sources.map((source) => ({
              accountId: source.accountId ?? undefined,
              assetId: source.assetId ?? undefined,
              kind: source.kind,
            })),
          today: input.today,
        },
      );
    }

    const sources =
      input.sources === undefined
        ? undefined
        : await this.resolveSources(goal, input.sources, input.today);
    const recalculate =
      (input.target !== undefined && input.target !== goal.target) ||
      (input.deadlineMonth !== undefined && input.deadlineMonth !== goal.deadlineMonth) ||
      sources !== undefined;
    const updated = await this.goalRepository.updateGoal(goal.id, {
      archivedAt: archivedAtOf(input.archived),
      color: input.color,
      deadlineMonth: input.deadlineMonth,
      icon: input.icon,
      itemDay: input.itemDay,
      name: input.name,
      notes: input.notes,
      originAccountId: input.originAccountId,
      sources,
      target: input.target,
    });

    if (recalculate && updated.archivedAt === null) {
      const [view] = await this.stateService.load([updated], input.today, new Set([updated.id]));

      await this.goalRepository.upsertGoalMonth({
        goalId: updated.id,
        month: view.month,
        needed: view.needed,
        savedAtStart: view.savedAtStart,
      });
    }

    return this.stateService.sync(updated, input.today, input.locale);
  }

  private async resolveSources(
    goal: GoalEntity,
    requests: SourceRequest[],
    today: string,
  ): Promise<GoalSourceWrite[]> {
    const accountIds = requests.flatMap((request) =>
      request.accountId ? [request.accountId] : [],
    );
    const figures = await this.figuresService.load(
      { accountIds, assetIds: [], sinceStartAccountIds: [] },
      { dates: [today], from: today, to: today, today },
    );
    const now = new Date();

    return requests.map((request) => {
      const existing = goal.sources.find((source) => sameSource(source, request));
      const account = request.accountId ? figures.accounts.get(request.accountId) : undefined;
      const mode =
        request.kind === 'ASSET'
          ? 'WHOLE_BALANCE'
          : (request.mode ?? existing?.mode ?? defaultModeOf(account?.type ?? 'CHECKING'));
      const keepsBaseline = mode === 'SINCE_START' && existing?.mode === 'SINCE_START';

      return {
        accountId: request.accountId ?? null,
        assetId: request.assetId ?? null,
        baseline:
          mode !== 'SINCE_START'
            ? null
            : baselineKept(keepsBaseline, existing?.baseline, account?.balances[today]),
        baselineAt: baselineAtOf(mode, keepsBaseline, existing?.baselineAt, now),
        cap: request.cap ?? null,
        id: existing?.id,
        kind: request.kind,
        mode,
      };
    });
  }
}
