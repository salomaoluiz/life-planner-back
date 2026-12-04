import { AgendaAsset, ReviewEntity } from '@investment/domain/entity/ReviewEntity';
import { IReviewRepository, IReviewUnit } from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const reviewOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
  { owner: OwnerType.FAMILY, ownerId: 'fam' },
];

export function agendaFixture(overrides: Partial<AgendaAsset> = {}): AgendaAsset {
  return {
    assetClass: 'BR_STOCK',
    assetId: 'asset-1',
    enteredAgendaOn: '2026-01-01',
    lastReviewedOn: null,
    name: 'Itausa PN',
    nextReviewOn: '2026-12-10',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    postponedAt: null,
    postponedFromOn: null,
    ticker: 'ITSA4',
    ...overrides,
  };
}
export function reviewFixture(overrides: Partial<ReviewEntity> = {}): ReviewEntity {
  return {
    assetId: 'asset-1',
    byName: 'Test User',
    byUserId: 'user-1',
    createdAt: new Date('2026-06-01T12:00:00Z'),
    id: 'review-1',
    matrix: null,
    note: 'Vacancy went up.',
    reviewedOn: '2026-06-01',
    snapshot: {
      costCents: 100_000,
      currency: 'BRL',
      currentValueCents: 105_300,
      portfolioBp: 10_000,
      quantity: '100.00000000',
      quoteAsOf: null,
      resultBp: 530,
      score: 80,
      unitPriceCents: 1053,
    },
    ...overrides,
  };
}
export function reviewUnitSpies(): Record<keyof IReviewUnit, jest.Mock> {
  return {
    agenda: jest.fn(),
    clearInactive: jest.fn(),
    insertReview: jest.fn(),
    saveSettings: jest.fn(),
    setDates: jest.fn(),
    setScore: jest.fn(),
    settings: jest.fn(),
  };
}
// `withLock` runs the work against the given unit spies.
export function reviewRepositorySpies(
  unit: Record<keyof IReviewUnit, jest.Mock>,
): Record<keyof IReviewRepository, jest.Mock> {
  return {
    deleteByOwner: jest.fn(),
    findAgenda: jest.fn(),
    findDue: jest.fn(),
    findLastReview: jest.fn(),
    findReviews: jest.fn(),
    findSettings: jest.fn(),
    findSettingsByOwners: jest.fn(),
    withLock: jest.fn(async (_access: unknown, work: (u: IReviewUnit) => Promise<unknown>) =>
      work(unit),
    ),
  };
}
