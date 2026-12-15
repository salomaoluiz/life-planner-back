import { SettlementAccount, SettlementLinkFacts } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const settlementOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

export function linkFactsFixture(
  overrides: Partial<SettlementLinkFacts> = {},
): SettlementLinkFacts {
  return {
    accountId: 'account-1',
    alreadySettlement: false,
    cardRow: false,
    categoryId: 'category-1',
    currency: 'BRL',
    date: '2027-03-22',
    externalLock: false,
    installment: false,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    projected: false,
    series: false,
    split: false,
    stockPurchase: false,
    systemRow: false,
    transfer: false,
    tripId: null,
    type: 'INCOME',
    value: 50000,
    ...overrides,
  };
}
export function settlementAccountFixture(
  overrides: Partial<SettlementAccount> = {},
): SettlementAccount {
  return {
    archived: false,
    currency: 'BRL',
    id: 'account-1',
    name: 'Checking',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    ...overrides,
  };
}
export function settlementRowSpies(): Record<keyof IFinanceSettlementRepository, jest.Mock> {
  return {
    createRow: jest.fn(),
    deleteRow: jest.fn(),
    findAccount: jest.fn(),
    findCandidates: jest.fn(),
    findLinkFacts: jest.fn(),
    findRow: jest.fn(),
    findRows: jest.fn(),
    linkRow: jest.fn(),
    releaseRow: jest.fn(),
    updateRow: jest.fn(),
  };
}
