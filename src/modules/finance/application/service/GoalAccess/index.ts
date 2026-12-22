import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { GOAL_MAX_YEARS_AHEAD } from '@finance/application/dto/Goal';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { AccountStatus } from '@finance/domain/enum';
import {
  IFinanceAccountRepository,
  IFinanceGoalRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import { addMonths } from '@finance/domain/service/FinancingSchedule';
import { goalNameKey } from '@finance/domain/service/GoalMessages';

export interface GoalSourceRequest {
  accountId?: string;
  assetId?: string;
  cap?: null | number;
  kind: 'ACCOUNT' | 'ASSET';
  mode?: 'SINCE_START' | 'WHOLE_BALANCE';
}

export function goalError(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}
// Spec 168 §4: a goal the caller can read (404 otherwise); `writable` also refuses an archived family (422).
export async function loadGoal(
  repository: IFinanceGoalRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
  writable: boolean,
): Promise<GoalEntity> {
  const goal = await repository.findGoalById(id);

  if (!goal || !hasOwnerAccess(accessibleOwners, goal)) {
    throw new NotFoundException('Goal not found');
  }
  if (writable) {
    ensureOwnerWritable(accessibleOwners, goal);
  }

  return goal;
}
// Spec 168 FR 1: on create and on a deadline change, from the current month to 30 years ahead.
export function assertDeadline(deadlineMonth: string, today: string): void {
  const month = today.slice(0, 7);

  if (deadlineMonth < month || deadlineMonth > addMonths(month, GOAL_MAX_YEARS_AHEAD * 12)) {
    throw goalError(
      'GOAL_DEADLINE_INVALID',
      'The deadline must be between this month and 30 years ahead',
    );
  }
}
// Spec 168 FR 1: unique per owner among the non-archived goals, ignoring case and accents.
export function assertNameFree(owned: GoalEntity[], name: string, exceptId?: string): void {
  const key = goalNameKey(name);

  if (
    owned.some(
      (goal) => goal.id !== exceptId && goal.archivedAt === null && goalNameKey(goal.name) === key,
    )
  ) {
    throw goalError('GOAL_NAME_TAKEN', 'You already have a goal with this name');
  }
}
// Spec 168 §4, FR 1: the sources and the origin account belong to the owner of the goal. A source that is already on
// the goal (`keep`) is not asked to be active again, so editing another field never fails on an archived account.
export async function assertGoalTargets(
  deps: { accounts: IFinanceAccountRepository; external: IGoalExternalSource },
  params: {
    accessibleOwners: OwnerAccess[];
    keep?: { accountIds: string[]; assetIds: string[] };
    originAccountId?: null | string;
    owner: OwnerAccess['owner'];
    ownerId: string;
    sources: GoalSourceRequest[];
    today: string;
  },
): Promise<void> {
  const target = { owner: params.owner, ownerId: params.ownerId };
  const accountIds = params.sources.flatMap((source) =>
    source.accountId ? [source.accountId] : [],
  );
  const assetIds = params.sources.flatMap((source) => (source.assetId ? [source.assetId] : []));

  if (
    new Set(accountIds).size !== accountIds.length ||
    new Set(assetIds).size !== assetIds.length
  ) {
    throw goalError('GOAL_SOURCE_INVALID', 'A source can be added once');
  }

  const [accounts, assets] = await Promise.all([
    deps.accounts.findAccountsByIds([
      ...accountIds,
      ...(params.originAccountId ? [params.originAccountId] : []),
    ]),
    assetIds.length === 0
      ? Promise.resolve([])
      : deps.external.assetFigures({
          assetIds,
          contributions: null,
          dates: [],
          today: params.today,
        }),
  ]);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  function sameOwner(account: AccountEntity | undefined) {
    return (
      account !== undefined &&
      hasOwnerAccess(params.accessibleOwners, account) &&
      account.owner === target.owner &&
      account.ownerId === target.ownerId
    );
  }
  function usable(account: AccountEntity | undefined) {
    return (
      sameOwner(account) && account?.status === AccountStatus.ACTIVE && account.currency === 'BRL'
    );
  }

  for (const id of accountIds) {
    const account = byId.get(id);
    const kept = params.keep?.accountIds.includes(id) ?? false;

    if (kept ? !sameOwner(account) : !usable(account)) {
      throw goalError(
        'GOAL_SOURCE_INVALID',
        'A source account must be an active BRL account of the same owner',
      );
    }
  }
  for (const id of assetIds) {
    const asset = assets.find((item) => item.id === id);
    const kept = params.keep?.assetIds.includes(id) ?? false;

    if (
      !asset ||
      asset.owner !== target.owner ||
      asset.ownerId !== target.ownerId ||
      (!kept && asset.archived)
    ) {
      throw goalError(
        'GOAL_SOURCE_INVALID',
        'A source asset must be an active asset of the same owner',
      );
    }
  }
  if (params.originAccountId) {
    if (accountIds.includes(params.originAccountId)) {
      throw goalError('GOAL_ORIGIN_IS_SOURCE', 'The origin account cannot be a source of the goal');
    }
    if (!usable(byId.get(params.originAccountId))) {
      throw goalError(
        'GOAL_ORIGIN_INVALID',
        'The origin must be an active BRL account of the same owner',
      );
    }
  }
}
