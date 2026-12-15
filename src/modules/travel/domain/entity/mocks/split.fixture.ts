import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripShareTargetKind } from '@travel/domain/enum';
import { ITripSplitRepository } from '@travel/domain/repository';
import { ViewTarget } from '@travel/domain/service/TripSplitView';

export const splitOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

export function splitRepositorySpies(): Record<keyof ITripSplitRepository, jest.Mock> {
  return {
    countGuestExpenses: jest.fn(),
    createGuestExpense: jest.fn(),
    deleteGuestExpense: jest.fn(),
    findGroups: jest.fn(),
    findGuestExpense: jest.fn(),
    findSettings: jest.fn(),
    findShares: jest.fn(),
    findUsage: jest.fn(),
    listGuestExpenses: jest.fn(),
    pruneShares: jest.fn(),
    redistribute: jest.fn(),
    replaceGroups: jest.fn(),
    saveSettings: jest.fn(),
    updateGuestExpense: jest.fn(),
    writeShares: jest.fn(),
  };
}
export function viewTargetFixture(overrides: Partial<ViewTarget> = {}): ViewTarget {
  return {
    amountBrl: 10000,
    categoryId: 'cat-1',
    date: '2027-04-13',
    description: 'Dinner',
    estimated: false,
    id: 'tx-1',
    kind: TripShareTargetKind.TRANSACTION,
    projected: false,
    ...overrides,
  };
}
