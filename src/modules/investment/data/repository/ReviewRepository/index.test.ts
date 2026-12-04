import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, unitSpies } from './index.mocks';

const access = { owner: OwnerType.USER, ownerId: 'u' };
function date(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}
const reviewRow = {
  asset_id: 'a1',
  cost_cents: BigInt(100_000),
  created_at: new Date('2026-06-01T12:00:00Z'),
  currency: 'BRL',
  current_value_cents: BigInt(105_300),
  id: 'r1',
  note: 'note',
  portfolio_bp: 700,
  quantity: new Prisma.Decimal('52'),
  quote_as_of: null,
  result_bp: 530,
  reviewed_by_name: 'Test User',
  reviewed_by_user_id: 'u',
  reviewed_on: date('2026-06-01'),
  score: 80,
  unit_price_cents: BigInt(1053),
};

describe('ReviewRepository', () => {
  it('SHOULD map the agenda rows to calendar days', async () => {
    spies.findAgenda.mockResolvedValue([
      {
        assetClass: 'BR_STOCK',
        assetId: 'a1',
        enteredAgendaOn: null,
        lastReviewedOn: date('2026-06-01'),
        name: 'Itausa',
        nextReviewOn: date('2026-12-10'),
        owner: 'USER',
        ownerId: 'u',
        postponedAt: null,
        postponedFromOn: date('2026-11-30'),
        ticker: 'ITSA4',
      },
    ]);

    expect(await setup.findAgenda([access])).toEqual([
      expect.objectContaining({
        lastReviewedOn: '2026-06-01',
        nextReviewOn: '2026-12-10',
        owner: OwnerType.USER,
        postponedFromOn: '2026-11-30',
      }),
    ]);
  });

  it('SHOULD map due rows, reviews and settings', async () => {
    spies.findDue.mockResolvedValue([
      {
        assetId: 'a1',
        name: 'n',
        nextReviewOn: date('2026-12-01'),
        owner: 'USER',
        ownerId: 'u',
        ticker: null,
      },
    ]);
    spies.findLastReview.mockResolvedValue(reviewRow);
    spies.findReviews.mockResolvedValue([reviewRow]);
    spies.findSettings.mockResolvedValue({ enabled: true, window_months: 6 });
    spies.findSettingsByOwners.mockResolvedValue([
      { enabled: false, owner_id: 'u', window_months: 3 },
    ]);

    expect((await setup.findDue([access], '2026-12-03'))[0]?.nextReviewOn).toBe('2026-12-01');
    expect(await setup.findLastReview('a1')).toMatchObject({
      reviewedOn: '2026-06-01',
      snapshot: { currentValueCents: 105_300, quantity: '52.00000000', unitPriceCents: 1053 },
    });
    expect(await setup.findReviews('a1', { id: 'r0', reviewedOn: '2026-07-01' }, 21)).toHaveLength(
      1,
    );
    expect(spies.findReviews).toHaveBeenCalledWith(
      'a1',
      { id: 'r0', reviewedOn: date('2026-07-01') },
      21,
    );
    expect(await setup.findSettings(access)).toEqual({ enabled: true, windowMonths: 6 });
    expect((await setup.findSettingsByOwners([access])).get('u')).toEqual({
      enabled: false,
      windowMonths: 3,
    });
  });

  it('SHOULD answer undefined without rows AND delete by owner', async () => {
    spies.findLastReview.mockResolvedValue(null);
    spies.findSettings.mockResolvedValue(null);

    expect(await setup.findLastReview('a1')).toBeUndefined();
    expect(await setup.findSettings(access)).toBeUndefined();

    await setup.deleteByOwner(access);

    expect(spies.deleteByOwner).toHaveBeenCalledWith('USER', 'u');
  });

  it('SHOULD run the unit through the lock AND translate dates and rows', async () => {
    unitSpies.agenda.mockResolvedValue([]);
    unitSpies.insertReview.mockResolvedValue({
      ...reviewRow,
      quantity: null,
      unit_price_cents: null,
    });
    unitSpies.saveSettings.mockResolvedValue({ enabled: true, window_months: 4 });
    unitSpies.settings
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ enabled: true, window_months: 4 });

    await setup.withLock(access, async (unit) => {
      expect(await unit.agenda()).toEqual([]);
      expect(await unit.settings()).toEqual({ enabled: false, windowMonths: 6 });
      expect(await unit.settings()).toEqual({ enabled: true, windowMonths: 4 });
      expect(await unit.saveSettings({ enabled: true, windowMonths: 4 })).toEqual({
        enabled: true,
        windowMonths: 4,
      });

      const review = await unit.insertReview({
        assetId: 'a1',
        byName: 'Test User',
        byUserId: 'u',
        note: null,
        reviewedOn: '2026-12-03',
        snapshot: {
          costCents: 1,
          currency: 'BRL',
          currentValueCents: 2,
          portfolioBp: null,
          quantity: null,
          quoteAsOf: null,
          resultBp: null,
          score: null,
          unitPriceCents: null,
        },
      });

      expect(review.snapshot.quantity).toBeNull();
      expect(review.snapshot.unitPriceCents).toBeNull();

      await unit.setDates([
        {
          assetId: 'a1',
          enteredAgendaOn: '2026-12-03',
          nextReviewOn: '2026-12-10',
          postponedFromOn: '2026-11-30',
        },
        { assetId: 'a2', enteredAgendaOn: null, nextReviewOn: null, postponedFromOn: null },
        { assetId: 'a3', nextReviewOn: '2026-12-11' },
      ]);
      await unit.setScore('a1', null);
      await unit.clearInactive();
    });

    expect(unitSpies.setDates).toHaveBeenCalledWith([
      expect.objectContaining({
        enteredAgendaOn: date('2026-12-03'),
        nextReviewOn: date('2026-12-10'),
        postponedFromOn: date('2026-11-30'),
      }),
      expect.objectContaining({ enteredAgendaOn: null, nextReviewOn: null, postponedFromOn: null }),
      expect.objectContaining({ enteredAgendaOn: undefined, nextReviewOn: date('2026-12-11') }),
    ]);
    expect(unitSpies.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({ reviewed_by_name: 'Test User', reviewed_on: date('2026-12-03') }),
    );
    expect(unitSpies.setScore).toHaveBeenCalledWith('a1', null);
  });

  it('SHOULD store the matrix and the answers with the review AND read the stored matrix (spec 142)', async () => {
    unitSpies.insertReview.mockResolvedValue({
      ...reviewRow,
      matrix_answered: 3,
      matrix_failed: true,
      matrix_score: 0,
      matrix_total: 5,
    });

    await setup.withLock(access, async (unit) => {
      const review = await unit.insertReview({
        answers: [
          {
            answer: 'YES' as never,
            groupId: 'g1',
            groupKind: 'WEIGHTED' as never,
            groupName: 'Brick',
            groupPosition: 1,
            groupWeight: 2,
            questionHint: null,
            questionId: 'q1',
            questionPosition: 0,
            questionText: 'Q',
          },
        ],
        assetId: 'a1',
        byName: 'Test User',
        byUserId: 'u',
        matrix: { answered: 3, failed: true, score: 0, total: 5 },
        note: null,
        reviewedOn: '2026-12-03',
        snapshot: {
          costCents: 1,
          currency: 'BRL',
          currentValueCents: 2,
          portfolioBp: null,
          quantity: null,
          quoteAsOf: null,
          resultBp: null,
          score: null,
          unitPriceCents: null,
        },
      });

      expect(review.matrix).toEqual({ answered: 3, failed: true, score: 0, total: 5 });
    });

    expect(unitSpies.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({
        answers: [
          expect.objectContaining({ group_name: 'Brick', question_id: 'q1', question_text: 'Q' }),
        ],
        matrix_answered: 3,
        matrix_failed: true,
        matrix_score: 0,
        matrix_total: 5,
      }),
    );
  });
});
