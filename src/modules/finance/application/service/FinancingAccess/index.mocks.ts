import { FinancingState, scheduleOf } from '@finance/application/service/FinancingState';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinancingPaymentRow } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const TODAY = '2027-01-15';
export const owners: OwnerAccess[] = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
export const account = {
  currency: 'BRL',
  id: 'account-1',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  status: 'ACTIVE',
} as unknown as AccountEntity;
export const category = {
  id: 'category-1',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  scopes: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  status: 'ACTIVE',
  type: 'EXPENSE',
} as unknown as CategoryEntity;

// A state as `FinancingStateService.load` would return it.
export function paidState(): FinancingState {
  return stateOf(buildFinancing(), [buildPayment()]);
}
export function stateOf(
  financing = buildFinancing(),
  payments: FinancingPaymentRow[] = [],
  events: FinancingEventEntity[] = [],
  today = TODAY,
): FinancingState {
  return {
    events,
    financing,
    item: undefined,
    payments,
    schedule: scheduleOf(financing, payments, events, today.slice(0, 7)),
  };
}

export const repositories = {
  accounts: { findAccountById: jest.fn() },
  categories: { findCategoryById: jest.fn() },
  financing: {
    createFinancing: jest.fn(),
    createFinancingEvent: jest.fn(),
    deleteFinancing: jest.fn(),
    deleteFinancingEvent: jest.fn(),
    findActiveFinancings: jest.fn(),
    findFinancingById: jest.fn(),
    findFinancingEventById: jest.fn(),
    findFinancingsByOwners: jest.fn(),
    updateFinancing: jest.fn(),
  },
  state: { load: jest.fn(), sync: jest.fn(), syncState: jest.fn() },
};

export function resetRepositories(): void {
  jest.clearAllMocks();
  repositories.accounts.findAccountById.mockResolvedValue(account);
  repositories.categories.findCategoryById.mockResolvedValue(category);
  repositories.financing.findFinancingById.mockResolvedValue(buildFinancing());
  repositories.financing.createFinancing.mockResolvedValue(buildFinancing());
  repositories.financing.updateFinancing.mockResolvedValue(buildFinancing());
  repositories.financing.findFinancingsByOwners.mockResolvedValue([buildFinancing()]);
  repositories.financing.findActiveFinancings.mockResolvedValue([buildFinancing()]);
  repositories.state.load.mockImplementation(
    async (financings: ReturnType<typeof buildFinancing>[]) =>
      financings.map((financing) => stateOf(financing)),
  );
  repositories.state.sync.mockImplementation(async (financing: ReturnType<typeof buildFinancing>) =>
    stateOf(financing),
  );
  repositories.state.syncState.mockResolvedValue(null);
}
