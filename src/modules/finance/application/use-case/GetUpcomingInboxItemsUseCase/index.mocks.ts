import { Test } from '@nestjs/testing';

import {
  FinancingState,
  FinancingStateService,
  scheduleOf,
} from '@finance/application/service/FinancingState';
import { GoalStateService, GoalView } from '@finance/application/service/GoalState';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { REINVESTMENT_TOTALS_SOURCE } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetUpcomingInboxItemsUseCase } from './index';

// region Mocks

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const financing = buildFinancing();
const goal = buildGoal({ deadlineMonth: '2027-06' });
const settings = new InvestmentReinvestmentSettingsEntity({
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
});

function financingState(overrides: Partial<FinancingState> = {}): FinancingState {
  return {
    events: [],
    financing,
    item: undefined,
    payments: [],
    schedule: scheduleOf(financing, [], [], '2026-12'),
    ...overrides,
  };
}
function goalView(overrides: Partial<GoalView> = {}): GoalView {
  return {
    cameIn: 0,
    goal,
    item: undefined,
    left: 30000,
    month: '2026-12',
    monthRow: undefined,
    needed: 30000,
    previous: null,
    saved: 90000,
    savedAtStart: 60000,
    skipped: false,
    sources: [],
    state: 'ON_TRACK',
    ...overrides,
  };
}
function inboxItem(overrides: Record<string, unknown>) {
  return Object.assign(new FinanceInboxItemEntityFixture().build(), overrides);
}

const financingRepositoryMock = { findFinancingsByOwners: jest.fn() };
const goalRepositoryMock = { findGoalsByOwners: jest.fn() };
const inboxRepositoryMock = { findReinvestmentItems: jest.fn() };
const recurrenceRepositoryMock = { findActiveTransferSeriesInto: jest.fn() };
const settingsRepositoryMock = { findSettingsByOwners: jest.fn() };
const financingStateMock = { load: jest.fn(), sync: jest.fn(), syncState: jest.fn() };
const goalStateMock = { load: jest.fn(), sync: jest.fn(), syncState: jest.fn() };
const totalsSourceMock = { getPlannedTotals: jest.fn(), getTotals: jest.fn() };
const createInboxItem = jest.fn();

// endregion Mocks

let setup: GetUpcomingInboxItemsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  financingRepositoryMock.findFinancingsByOwners.mockResolvedValue([financing]);
  goalRepositoryMock.findGoalsByOwners.mockResolvedValue([goal]);
  settingsRepositoryMock.findSettingsByOwners.mockResolvedValue([settings]);
  inboxRepositoryMock.findReinvestmentItems.mockResolvedValue([]);
  recurrenceRepositoryMock.findActiveTransferSeriesInto.mockResolvedValue([]);
  financingStateMock.load.mockImplementation(async (financings: unknown[]) =>
    financings.length > 0 ? [financingState()] : [],
  );
  goalStateMock.load.mockImplementation(async (goals: unknown[]) =>
    goals.length > 0 ? [goalView()] : [],
  );
  totalsSourceMock.getPlannedTotals.mockResolvedValue(
    ['2027-01', '2027-02'].map((month) => ({ missingFxCount: 1, month, totalCents: 29500 })),
  );

  const module = await Test.createTestingModule({
    providers: [
      GetUpcomingInboxItemsUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: financingRepositoryMock },
      { provide: 'IFinanceGoalRepository', useValue: goalRepositoryMock },
      {
        provide: 'IFinanceInboxRepository',
        useValue: { ...inboxRepositoryMock, createInboxItem },
      },
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
      { provide: 'IReinvestmentSettingsRepository', useValue: settingsRepositoryMock },
      { provide: FinancingStateService, useValue: financingStateMock },
      { provide: GoalStateService, useValue: goalStateMock },
      { provide: REINVESTMENT_TOTALS_SOURCE, useValue: totalsSourceMock },
    ],
  }).compile();

  setup = module.get(GetUpcomingInboxItemsUseCase);
});

const mocks = {
  accessibleOwners,
  archivedFamily,
  createInboxItem,
  family,
  financing,
  financingRepository: financingRepositoryMock,
  financingState,
  financingStateService: financingStateMock,
  goal,
  goalRepository: goalRepositoryMock,
  goalStateService: goalStateMock,
  goalView,
  inboxItem,
  inboxRepository: inboxRepositoryMock,
  personal,
  recurrenceRepository: recurrenceRepositoryMock,
  settings,
  settingsRepository: settingsRepositoryMock,
  totalsSource: totalsSourceMock,
};
const statuses = FinanceInboxStatus;
const spies = {};

export { mocks, setup, spies, statuses };
