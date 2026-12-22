import { GoalView } from '@finance/application/service/GoalState';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { buildGoal, buildGoalMonth } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const TODAY = '2026-12-03';
export const owners: OwnerAccess[] = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

export function accountOf(overrides: Record<string, unknown> = {}): AccountEntity {
  return {
    currency: 'BRL',
    id: 'account-savings',
    name: 'Savings',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    status: 'ACTIVE',
    type: 'SAVINGS',
    ...overrides,
  } as unknown as AccountEntity;
}
export function assetFigure(overrides: Record<string, unknown> = {}) {
  return {
    archived: false,
    assetClass: 'BR_STOCK',
    contribution: 0,
    id: 'asset-1',
    name: 'Stock',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    rateMissing: false,
    values: {},
    ...overrides,
  };
}
// A view as `GoalStateService.load` would return it.
export function viewOf(overrides: Partial<GoalView> = {}): GoalView {
  const goal = overrides.goal ?? buildGoal();

  return {
    cameIn: 0,
    goal,
    item: undefined,
    left: 30000,
    month: '2026-12',
    monthRow: buildGoalMonth(),
    needed: 30000,
    previous: null,
    saved: 90000,
    savedAtStart: 90000,
    skipped: false,
    sources: [],
    state: 'ON_TRACK',
    ...overrides,
  };
}

export const repositories = {
  accounts: { findAccountsByIds: jest.fn(), findPaidTransferInflows: jest.fn() },
  external: { assetFigures: jest.fn(), tripGoals: jest.fn() },
  figures: { load: jest.fn() },
  freeze: { execute: jest.fn() },
  gate: { run: jest.fn() },
  goals: {
    countGoalsByOwner: jest.fn(),
    createGoal: jest.fn(),
    deleteGoal: jest.fn(),
    findActiveGoals: jest.fn(),
    findGoalById: jest.fn(),
    findGoalMonths: jest.fn(),
    findGoalsByIds: jest.fn(),
    findGoalsByOwners: jest.fn(),
    findUnfrozenGoalMonths: jest.fn(),
    freezeGoalMonth: jest.fn(),
    setGoalMonthSkipped: jest.fn(),
    updateGoal: jest.fn(),
    upsertGoalMonth: jest.fn(),
  },
  inbox: {
    deleteOpenGoalItemsBefore: jest.fn(),
    findInboxItemById: jest.fn(),
  },
  state: { ensureRows: jest.fn(), load: jest.fn(), sync: jest.fn(), syncState: jest.fn() },
};

export function resetRepositories(): void {
  jest.clearAllMocks();
  repositories.accounts.findAccountsByIds.mockImplementation(async (ids: string[]) =>
    ids.map((id) => accountOf({ id })),
  );
  repositories.accounts.findPaidTransferInflows.mockResolvedValue([]);
  repositories.external.assetFigures.mockResolvedValue([]);
  repositories.external.tripGoals.mockResolvedValue({ cards: [], sources: [] });
  repositories.figures.load.mockResolvedValue({
    accounts: new Map([
      [
        'account-savings',
        {
          archived: false,
          balances: { '2026-11-30': 60000, '2026-12-03': 90000 },
          currency: 'BRL',
          id: 'account-savings',
          inflow: 0,
          name: 'Savings',
          type: 'SAVINGS',
        },
      ],
    ]),
    assets: new Map(),
    transferIns: [],
  });
  repositories.gate.run.mockResolvedValue(undefined);
  repositories.goals.createGoal.mockResolvedValue(buildGoal());
  repositories.goals.findGoalById.mockResolvedValue(buildGoal());
  repositories.goals.findGoalMonths.mockResolvedValue([]);
  repositories.goals.findGoalsByIds.mockResolvedValue([buildGoal()]);
  repositories.goals.findGoalsByOwners.mockResolvedValue([]);
  repositories.goals.findActiveGoals.mockResolvedValue([buildGoal()]);
  repositories.goals.findUnfrozenGoalMonths.mockResolvedValue([]);
  repositories.goals.updateGoal.mockImplementation(async () => buildGoal());
  repositories.inbox.deleteOpenGoalItemsBefore.mockResolvedValue(0);
  repositories.state.load.mockImplementation(async (goals: ReturnType<typeof buildGoal>[]) =>
    goals.map((goal) => viewOf({ goal })),
  );
  repositories.state.sync.mockImplementation(async (goal: ReturnType<typeof buildGoal>) =>
    viewOf({ goal }),
  );
  repositories.state.syncState.mockResolvedValue(undefined);
  repositories.state.ensureRows.mockResolvedValue(undefined);
  repositories.freeze.execute.mockResolvedValue(0);
}
