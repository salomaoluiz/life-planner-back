import GoalEntity, { GoalSourceEntity } from '@finance/domain/entity/GoalEntity';
import GoalMonthEntity from '@finance/domain/entity/GoalMonthEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// A printer goal: R$ 3.000,00 by 2027-06, one savings account source, item on day 1.
export function buildGoal(overrides: Partial<ConstructorParameters<typeof GoalEntity>[0]> = {}) {
  return new GoalEntity({
    createdAt: new Date('2026-12-03T10:00:00.000Z'),
    deadlineMonth: '2027-06',
    id: 'goal-1',
    itemDay: 1,
    name: 'Printer',
    originAccountId: 'account-origin',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    sources: [buildGoalSource()],
    target: 300000,
    updatedAt: new Date('2026-12-03T10:00:00.000Z'),
    ...overrides,
  });
}
export function buildGoalMonth(
  overrides: Partial<ConstructorParameters<typeof GoalMonthEntity>[0]> = {},
) {
  return new GoalMonthEntity({
    goalId: 'goal-1',
    month: '2026-12',
    needed: 30000,
    savedAtStart: 90000,
    ...overrides,
  });
}
export function buildGoalSource(overrides: Partial<GoalSourceEntity> = {}): GoalSourceEntity {
  return {
    accountId: 'account-savings',
    assetId: null,
    baseline: null,
    baselineAt: null,
    cap: null,
    id: 'source-1',
    kind: 'ACCOUNT',
    mode: 'WHOLE_BALANCE',
    position: 0,
    ...overrides,
  };
}
