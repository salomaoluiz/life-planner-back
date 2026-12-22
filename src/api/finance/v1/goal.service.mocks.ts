import { Test } from '@nestjs/testing';

import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { GoalService } from '@api/finance/v1/goal.service';
import { GoalView } from '@finance/application/service/GoalState';
import { CreateGoalUseCase } from '@finance/application/use-case/CreateGoalUseCase';
import { DeleteGoalUseCase } from '@finance/application/use-case/DeleteGoalUseCase';
import { GetAccountFavoriteUseCase } from '@finance/application/use-case/GetAccountFavoriteUseCase';
import { GetGoalsUseCase } from '@finance/application/use-case/GetGoalsUseCase';
import { GetGoalUseCase } from '@finance/application/use-case/GetGoalUseCase';
import { PreviewGoalUseCase } from '@finance/application/use-case/PreviewGoalUseCase';
import { UpdateGoalUseCase } from '@finance/application/use-case/UpdateGoalUseCase';
import { buildGoal, buildGoalMonth } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const userId = 'user-1';
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: userId }];

export function viewMock(overrides: Partial<GoalView> = {}): GoalView {
  return {
    cameIn: 34000,
    goal: buildGoal({ notes: 'for work' }),
    item: undefined,
    left: 0,
    month: '2026-12',
    monthRow: buildGoalMonth(),
    needed: 30000,
    previous: null,
    saved: 124000,
    savedAtStart: 90000,
    skipped: false,
    sources: [
      {
        accountId: 'account-savings',
        accountType: 'SAVINGS',
        archived: false,
        assetClass: null,
        assetId: null,
        cameIn: 34000,
        cap: null,
        counted: 124000,
        id: 'source-1',
        kind: 'ACCOUNT',
        mode: 'WHOLE_BALANCE',
        name: 'Savings',
        rateMissing: false,
        value: 124000,
      },
    ],
    state: 'AHEAD',
    ...overrides,
  };
}

const useCases = {
  create: { execute: jest.fn() },
  delete: { execute: jest.fn() },
  favorite: { execute: jest.fn() },
  get: { execute: jest.fn() },
  getAll: { execute: jest.fn() },
  preview: { execute: jest.fn() },
  update: { execute: jest.fn() },
};
const access = { resolve: jest.fn() };
let setup: GoalService;

beforeEach(async () => {
  jest.clearAllMocks();
  access.resolve.mockResolvedValue(accessibleOwners);
  useCases.favorite.execute.mockResolvedValue('account-origin');
  useCases.create.execute.mockResolvedValue(viewMock());
  useCases.update.execute.mockResolvedValue(viewMock());
  useCases.get.execute.mockResolvedValue({
    months: [{ cameIn: 34000, month: '2026-12', needed: 30000, skipped: false }],
    overlaps: [],
    plan: [{ amount: 30000, month: '2027-01', savedAfter: 154000 }],
    view: viewMock(),
  });
  useCases.getAll.execute.mockResolvedValue({
    totals: {
      cameInThisMonth: 0,
      leftThisMonth: 0,
      neededThisMonth: 0,
      openItems: 0,
      saved: 0,
      target: 0,
    },
    tripGoals: [],
    views: [viewMock()],
  });
  useCases.preview.execute.mockResolvedValue({ saved: 0 });

  const module = await Test.createTestingModule({
    providers: [
      GoalService,
      { provide: CreateGoalUseCase, useValue: useCases.create },
      { provide: DeleteGoalUseCase, useValue: useCases.delete },
      { provide: FinanceAccessService, useValue: access },
      { provide: GetAccountFavoriteUseCase, useValue: useCases.favorite },
      { provide: GetGoalUseCase, useValue: useCases.get },
      { provide: GetGoalsUseCase, useValue: useCases.getAll },
      { provide: PreviewGoalUseCase, useValue: useCases.preview },
      { provide: UpdateGoalUseCase, useValue: useCases.update },
    ],
  }).compile();

  setup = module.get(GoalService);
});

const mocks = { accessibleOwners, useCases, userId };

export { mocks, setup };
