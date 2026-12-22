import { Test } from '@nestjs/testing';

import { ReviewService } from '@api/investment/v1/review.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindDueReviewsForOwnersUseCase } from '@investment/application/use-case/FindDueReviewsForOwnersUseCase';
import { GetAssetReviewsUseCase } from '@investment/application/use-case/GetAssetReviewsUseCase';
import { GetReviewContextUseCase } from '@investment/application/use-case/GetReviewContextUseCase';
import { GetReviewsSummaryUseCase } from '@investment/application/use-case/GetReviewsSummaryUseCase';
import { GetReviewsUseCase } from '@investment/application/use-case/GetReviewsUseCase';
import { MarkAssetReviewedUseCase } from '@investment/application/use-case/MarkAssetReviewedUseCase';
import { PostponeReviewUseCase } from '@investment/application/use-case/PostponeReviewUseCase';
import { SetReviewSettingsUseCase } from '@investment/application/use-case/SetReviewSettingsUseCase';
import { UndoPostponeReviewUseCase } from '@investment/application/use-case/UndoPostponeReviewUseCase';
import { reviewFixture } from '@investment/domain/entity/mocks/review.fixture';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

const spies = {
  assetReviews: jest.fn(),
  context: jest.fn(),
  families: jest.fn(),
  get: jest.fn(),
  markReviewed: jest.fn(),
  postpone: jest.fn(),
  setSettings: jest.fn(),
  summary: jest.fn(),
  undo: jest.fn(),
  user: jest.fn(),
};
let setup: ReviewService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'family-1' }]);
  spies.user.mockResolvedValue({ name: 'Test User' });

  const module = await Test.createTestingModule({
    providers: [
      ReviewService,
      { provide: GetReviewsUseCase, useValue: { execute: spies.get } },
      { provide: GetReviewsSummaryUseCase, useValue: { execute: spies.summary } },
      { provide: SetReviewSettingsUseCase, useValue: { execute: spies.setSettings } },
      { provide: MarkAssetReviewedUseCase, useValue: { execute: spies.markReviewed } },
      { provide: PostponeReviewUseCase, useValue: { execute: spies.postpone } },
      { provide: UndoPostponeReviewUseCase, useValue: { execute: spies.undo } },
      { provide: GetAssetReviewsUseCase, useValue: { execute: spies.assetReviews } },
      { provide: GetReviewContextUseCase, useValue: { execute: spies.context } },
      { provide: FindDueReviewsForOwnersUseCase, useValue: { execute: jest.fn() } },
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: FindUserByIdUseCase, useValue: { execute: spies.user } },
    ],
  }).compile();

  setup = module.get(ReviewService);
});

describe('ReviewService review-context (spec 170)', () => {
  it('SHOULD read with the owners of the caller AND serialize the quote time', async () => {
    spies.context.mockResolvedValue({
      quotes: { asOf: new Date('2026-12-22T13:05:00Z'), stale: false },
      sector: { assetCount: 0, name: null, ownerSectors: [], portfolioBp: 0, source: null },
    });

    const result = await setup.getContext('user-1', 'asset-1', '2026-12-22');

    expect(spies.context).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: 'USER', ownerId: 'user-1' },
        { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
      ],
      id: 'asset-1',
      today: '2026-12-22',
    });
    expect(result.quotes.asOf).toBe('2026-12-22T13:05:00.000Z');

    spies.context.mockResolvedValue({
      quotes: { asOf: null, stale: true },
      sector: { assetCount: 0, name: null, ownerSectors: [], portfolioBp: 0, source: null },
    });

    expect((await setup.getContext('user-1', 'asset-1')).quotes.asOf).toBeNull();
    expect(spies.context.mock.calls[1]?.[0].today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('ReviewService', () => {
  it('SHOULD read with the caller and every family they reach, dates as ISO strings', async () => {
    spies.get.mockResolvedValue({
      featured: {
        asset: { assetClass: 'BR_STOCK', id: 'a' },
        lastReview: reviewFixture({
          snapshot: { ...reviewFixture().snapshot, quoteAsOf: new Date('2026-12-01T10:00:00Z') },
        }),
      },
      queue: { overdue: [], today: [], upcoming: [] },
      quotes: { asOf: new Date('2026-12-01T10:00:00Z'), stale: false },
    });

    const result = await setup.get('user-1', 'user-1', '2026-12-03');

    expect(spies.get).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: 'USER', ownerId: 'user-1' },
          { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
        ],
        today: '2026-12-03',
      }),
    );
    expect(result.quotes.asOf).toBe('2026-12-01T10:00:00.000Z');
    expect(result.featured?.lastReview?.snapshot.quoteAsOf).toBe('2026-12-01T10:00:00.000Z');
  });

  it('SHOULD answer a section without a featured asset', async () => {
    spies.get.mockResolvedValue({
      featured: null,
      queue: { overdue: [], today: [], upcoming: [] },
      quotes: { asOf: null, stale: false },
    });

    expect((await setup.get('user-1', 'user-1')).featured).toBeNull();
    expect(spies.get.mock.calls[0]?.[0].today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('SHOULD review with the name of the user AND serialize the result', async () => {
    spies.markReviewed.mockResolvedValue({
      matrix: { answered: 1, failed: false, perGroup: [], score: 80, total: 2 },
      nextReviewOn: '2027-05-14',
      review: reviewFixture({ matrix: { answered: 1, failed: false, score: 80, total: 2 } }),
    });

    const result = await setup.markReviewed('user-1', 'a1', {
      answers: [{ answer: null, questionId: 'q-1' }],
      note: 'ok',
      today: '2026-12-03',
    });

    expect(spies.markReviewed).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a1', reviewerId: 'user-1', reviewerName: 'Test User' }),
    );
    expect(spies.markReviewed).toHaveBeenCalledWith(
      expect.objectContaining({ answers: [{ answer: null, questionId: 'q-1' }] }),
    );
    expect(result.nextReviewOn).toBe('2027-05-14');
    expect(result.review.snapshot.quoteAsOf).toBeNull();
    expect(result.review.matrix).toEqual({ failed: false, score: 80 });
    expect(result.matrix).toEqual({
      answered: 1,
      failed: false,
      perGroup: [],
      score: 80,
      total: 2,
    });

    spies.markReviewed.mockResolvedValue({
      matrix: null,
      nextReviewOn: '2027-05-14',
      review: reviewFixture(),
    });

    expect((await setup.markReviewed('user-1', 'a1', {})).matrix).toBeNull();
  });

  it('SHOULD postpone, undo, save settings, summarize AND list the history', async () => {
    spies.postpone.mockResolvedValue({
      nextReviewOn: '2026-12-11',
      undoUntil: new Date('2026-12-03T15:10:00Z'),
    });
    spies.undo.mockResolvedValue({ nextReviewOn: '2026-11-30' });
    spies.setSettings.mockResolvedValue({ counts: {}, settings: {} });
    spies.summary.mockResolvedValue({ enabled: false });
    spies.assetReviews.mockResolvedValue({ items: [reviewFixture()], nextCursor: null });

    expect((await setup.postpone('user-1', 'a1')).undoUntil).toBe('2026-12-03T15:10:00.000Z');
    expect(await setup.undoPostpone('user-1', 'a1', '2026-12-03')).toEqual({
      nextReviewOn: '2026-11-30',
    });
    await setup.setSettings('user-1', { enabled: true, ownerId: 'user-1', windowMonths: 6 });
    await setup.getSummary('user-1', undefined);
    expect((await setup.getAssetReviews('user-1', 'a1', 'c')).items).toHaveLength(1);
    expect(spies.assetReviews).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: 'c', id: 'a1' }),
    );
  });
});
