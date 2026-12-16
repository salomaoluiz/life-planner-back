import { TripGroupInfo, TripGroupType, TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const tripOwner = { owner: OwnerType.FAMILY, ownerId: 'fam-1' };
export const tripInput = {
  endDate: '2027-03-20',
  id: 'trip-1',
  owner: OwnerType.FAMILY,
  ownerId: 'fam-1',
  startDate: '2027-03-01',
};
export const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: false, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

export function tripGroup(overrides: Partial<TripGroupInfo> = {}): TripGroupInfo {
  return {
    bookingId: null,
    externallyLocked: false,
    groupId: 'g1',
    groupType: TripGroupType.SINGLE,
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    stockPurchase: false,
    systemRow: false,
    tripId: null,
    ...overrides,
  };
}
export function tripRepositorySpies(): Record<keyof IFinanceTripRepository, jest.Mock> {
  return {
    countRows: jest.fn(),
    findCandidates: jest.fn(),
    findGroups: jest.fn(),
    findPopularCategoryIds: jest.fn(),
    findRowById: jest.fn(),
    findRows: jest.fn(),
    findRowsByTrips: jest.fn(),
    linkGroups: jest.fn(),
    unlinkBookingGroup: jest.fn(),
    unlinkRow: jest.fn(),
    unlinkUserFromFamilyTrips: jest.fn(),
  };
}
export function tripRow(overrides: Partial<TripRow> = {}): TripRow {
  return {
    accountId: null,
    accountName: null,
    amountEstimated: false,
    bookingId: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#112233',
    categoryId: 'cat-1',
    categoryName: 'Food',
    createdAt: new Date('2027-01-01T00:00:00Z'),
    creditCardId: null,
    currency: 'BRL',
    date: '2027-03-10',
    description: 'Dinner',
    id: 'row-1',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    local: null,
    occurrenceNumber: null,
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    paid: null,
    projected: false,
    recurrenceId: null,
    splitDescription: null,
    splitId: null,
    systemKey: null as null | SystemCategoryKey,
    transferDescription: null,
    transferId: null,
    type: TransactionType.EXPENSE,
    value: 1000,
    ...overrides,
  };
}
