import { Test } from '@nestjs/testing';

import { GoalFigures, GoalFiguresService } from '@finance/application/service/GoalFigures';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import {
  buildGoal,
  buildGoalMonth,
  buildGoalSource,
} from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GoalStateService } from './index';

export const TODAY = '2026-12-03';
export const START_DAY = '2026-11-30';

export const repositories = {
  figures: { load: jest.fn() },
  goals: { findGoalMonths: jest.fn(), upsertGoalMonth: jest.fn() },
  inbox: {
    createInboxItem: jest.fn(),
    deleteInboxItem: jest.fn(),
    findGoalItems: jest.fn(),
    updateInboxItem: jest.fn(),
  },
};

// The printer goal of the spec: R$ 3.000,00 by 2027-06, a savings account holding R$ 900,00.
export function figuresOf(
  overrides: {
    balance?: number;
    balanceStart?: number;
    inflow?: number;
    transferIns?: GoalFigures['transferIns'];
    type?: string;
  } = {},
  accountId = 'account-savings',
): GoalFigures {
  return {
    accounts: new Map([
      [
        accountId,
        {
          archived: false,
          balances: {
            [START_DAY]: overrides.balanceStart ?? 90000,
            [TODAY]: overrides.balance ?? 90000,
          },
          currency: 'BRL',
          id: accountId,
          inflow: overrides.inflow ?? 0,
          name: 'Savings',
          type: overrides.type ?? 'SAVINGS',
        },
      ],
    ]),
    assets: new Map(),
    transferIns: overrides.transferIns ?? [],
  };
}
export function itemOf(
  overrides: Partial<ConstructorParameters<typeof FinanceInboxItemEntity>[0]> = {},
) {
  return new FinanceInboxItemEntity({
    accountId: 'account-origin',
    amount: 30000,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    date: '2026-12-01',
    description: 'Guardar para Printer',
    goalId: 'goal-1',
    id: 'item-1',
    kind: FinanceInboxKind.TRANSFER,
    month: '2026-12-01',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    source: FinanceInboxSource.GOAL,
    status: FinanceInboxStatus.OPEN,
    toAccountId: 'account-savings',
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  });
}
export function resetMocks(): void {
  jest.clearAllMocks();
  repositories.figures.load.mockResolvedValue(figuresOf());
  repositories.goals.findGoalMonths.mockResolvedValue([buildGoalMonth()]);
  repositories.goals.upsertGoalMonth.mockResolvedValue(undefined);
  repositories.inbox.findGoalItems.mockResolvedValue([]);
  repositories.inbox.createInboxItem.mockImplementation(async (params) =>
    itemOf({ ...params, id: 'item-new' }),
  );
  repositories.inbox.updateInboxItem.mockImplementation(async (id, params) =>
    itemOf({ id, ...params }),
  );
  repositories.inbox.deleteInboxItem.mockResolvedValue(undefined);
}

let setup: GoalStateService;

beforeEach(async () => {
  resetMocks();
  const module = await Test.createTestingModule({
    providers: [
      GoalStateService,
      { provide: 'IFinanceGoalRepository', useValue: repositories.goals },
      { provide: 'IFinanceInboxRepository', useValue: repositories.inbox },
      { provide: GoalFiguresService, useValue: repositories.figures },
    ],
  }).compile();

  setup = module.get(GoalStateService);
});

export { buildGoal, buildGoalMonth, buildGoalSource, setup };
