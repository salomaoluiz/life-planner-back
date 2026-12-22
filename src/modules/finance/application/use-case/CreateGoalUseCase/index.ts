import { ForbiddenException, Inject } from '@nestjs/common';

import { CreateGoalInput, CreateGoalSchema } from '@finance/application/dto/Goal';
import {
  assertDeadline,
  assertGoalTargets,
  assertNameFree,
  goalError,
} from '@finance/application/service/GoalAccess';
import { dayBefore, GoalFiguresService } from '@finance/application/service/GoalFigures';
import { GoalStateService, GoalView } from '@finance/application/service/GoalState';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { AccountStatus } from '@finance/domain/enum';
import {
  GOAL_EXTERNAL_SOURCE,
  GoalSourceWrite,
  IFinanceAccountRepository,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { neededOf } from '@finance/domain/service/GoalPlan';
import { defaultModeOf } from '@finance/domain/service/GoalSavings';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 168 FR 1, 9, 14: creates the goal, stores the row of the current month (`needed` from what is saved now) and, when
// the month has something left to save, its "To record" item. The baseline of a `SINCE_START` source is the balance now.
export class CreateGoalUseCase implements UseCaseWithParams<CreateGoalInput, GoalView> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject('IFinanceGoalRepository') private readonly goalRepository: IFinanceGoalRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
    @Inject(GoalFiguresService) private readonly figuresService: GoalFiguresService,
    @Inject(GoalStateService) private readonly stateService: GoalStateService,
  ) {}

  async execute(params: CreateGoalInput): Promise<GoalView> {
    const input = validate(CreateGoalSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    if (input.sources.length === 0) {
      throw goalError('GOAL_SOURCES_REQUIRED', 'Choose where the money is kept');
    }

    assertDeadline(input.deadlineMonth, input.today);
    assertNameFree(await this.goalRepository.findGoalsByOwners([target]), input.name);

    // FR 1: the favorite account is the default origin when it belongs to the owner.
    const originAccountId = await this.resolveOrigin(input);

    await assertGoalTargets(
      { accounts: this.accountRepository, external: this.external },
      {
        accessibleOwners: input.accessibleOwners,
        originAccountId,
        ...target,
        sources: input.sources,
        today: input.today,
      },
    );

    const month = input.today.slice(0, 7);
    const startDay = dayBefore(`${month}-01`);
    const figures = await this.figuresService.load(
      {
        accountIds: input.sources.flatMap((source) => (source.accountId ? [source.accountId] : [])),
        assetIds: input.sources.flatMap((source) => (source.assetId ? [source.assetId] : [])),
        sinceStartAccountIds: [],
      },
      { dates: [input.today, startDay], from: `${month}-01`, to: input.today, today: input.today },
    );
    const now = new Date();
    const sources: GoalSourceWrite[] = input.sources.map((source) => {
      const account = source.accountId ? figures.accounts.get(source.accountId) : undefined;
      const mode =
        source.kind === 'ASSET'
          ? 'WHOLE_BALANCE'
          : (source.mode ?? defaultModeOf(account?.type ?? 'CHECKING'));

      return {
        accountId: source.accountId ?? null,
        assetId: source.assetId ?? null,
        baseline: mode === 'SINCE_START' ? (account?.balances[input.today] ?? 0) : null,
        baselineAt: mode === 'SINCE_START' ? now : null,
        cap: source.cap ?? null,
        kind: source.kind,
        mode,
      };
    });
    const goal = await this.goalRepository.createGoal({
      color: input.color,
      createdBy: input.userId,
      deadlineMonth: input.deadlineMonth,
      icon: input.icon,
      itemDay: input.itemDay,
      name: input.name,
      notes: input.notes,
      originAccountId,
      owner: input.owner,
      ownerId: input.ownerId,
      sources,
      target: input.target,
    });
    // FR 9: at creation the amount follows the saved value now (not the end of the previous month).
    const [view] = await this.stateService.load([goal], input.today);

    await this.goalRepository.upsertGoalMonth({
      goalId: goal.id,
      month,
      needed: neededOf({
        deadlineMonth: goal.deadlineMonth,
        month,
        savedAtStart: view.saved,
        target: goal.target,
      }),
      savedAtStart: view.saved,
    });

    return this.stateService.sync(goal, input.today, input.locale);
  }

  private async resolveOrigin(input: {
    favoriteAccountId?: string;
    originAccountId?: null | string;
    owner: OwnerType;
    ownerId: string;
    sources: { accountId?: string }[];
  }): Promise<null | string> {
    if (typeof input.originAccountId === 'string') {
      return input.originAccountId;
    }
    if (input.originAccountId === null || !input.favoriteAccountId) {
      return null;
    }

    const [favorite] = await this.accountRepository.findAccountsByIds([input.favoriteAccountId]);

    return favorite &&
      favorite.owner === input.owner &&
      favorite.ownerId === input.ownerId &&
      favorite.status === AccountStatus.ACTIVE &&
      favorite.currency === 'BRL' &&
      !input.sources.some((source) => source.accountId === favorite.id)
      ? favorite.id
      : null;
  }
}
