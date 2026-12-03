import { buildQueue, countAgenda, daysUntilDue, pickFeatured, ReviewAgendaItem } from './index';

const TODAY = '2026-12-03';

function item(overrides: Partial<ReviewAgendaItem>): ReviewAgendaItem {
  return {
    assetClass: 'BR_STOCK',
    assetId: 'a',
    enteredAgendaOn: '2026-01-01',
    lastReviewedOn: null,
    name: 'Name',
    nextReviewOn: '2026-12-10',
    ticker: 'AAA',
    ...overrides,
  };
}

describe('ReviewDue', () => {
  it('SHOULD count the days until due, negative when overdue', () => {
    expect(daysUntilDue('2026-11-30', TODAY)).toBe(-3);
    expect(daysUntilDue(TODAY, TODAY)).toBe(0);
    expect(daysUntilDue('2026-12-10', TODAY)).toBe(7);
  });

  describe('pickFeatured', () => {
    it('SHOULD pick the oldest last review, or the agenda entry when never reviewed', () => {
      const featured = pickFeatured([
        item({ assetId: 'new', enteredAgendaOn: '2026-11-01', lastReviewedOn: null }),
        item({ assetId: 'old', lastReviewedOn: '2026-06-05' }),
        item({ assetId: 'mid', lastReviewedOn: '2026-09-01' }),
      ]);

      expect(featured?.assetId).toBe('old');
    });

    it('SHOULD break ties by next date and then ticker AND return undefined for no assets', () => {
      const featured = pickFeatured([
        item({
          assetId: 'z',
          lastReviewedOn: '2026-06-05',
          nextReviewOn: '2026-12-12',
          ticker: 'A',
        }),
        item({
          assetId: 'y',
          lastReviewedOn: '2026-06-05',
          nextReviewOn: '2026-12-11',
          ticker: 'B',
        }),
        item({
          assetId: 'x',
          lastReviewedOn: '2026-06-05',
          nextReviewOn: '2026-12-11',
          ticker: 'A',
        }),
      ]);

      expect(featured?.assetId).toBe('x');
      expect(pickFeatured([])).toBeUndefined();
    });
  });

  describe('buildQueue', () => {
    it('SHOULD split overdue, today and the next 30 days AND leave later dates out', () => {
      const queue = buildQueue(
        [
          item({ assetId: 'late2', nextReviewOn: '2026-12-02' }),
          item({ assetId: 'late1', nextReviewOn: '2026-11-20' }),
          item({ assetId: 'now', nextReviewOn: TODAY }),
          item({ assetId: 'soon', nextReviewOn: '2026-12-20' }),
          item({ assetId: 'edge', nextReviewOn: '2027-01-02' }),
          item({ assetId: 'far', nextReviewOn: '2027-01-03' }),
        ],
        TODAY,
      );

      expect(queue.overdue.map((entry) => entry.assetId)).toEqual(['late1', 'late2']);
      expect(queue.today.map((entry) => entry.assetId)).toEqual(['now']);
      expect(queue.upcoming.map((entry) => entry.assetId)).toEqual(['soon', 'edge']);
    });
  });
});

describe('countAgenda', () => {
  it('SHOULD count overdue, today and never reviewed assets', () => {
    expect(
      countAgenda(
        [
          { lastReviewedOn: null, nextReviewOn: '2026-12-01' },
          { lastReviewedOn: '2026-06-01', nextReviewOn: TODAY },
          { lastReviewedOn: '2026-06-01', nextReviewOn: '2026-12-20' },
        ],
        TODAY,
      ),
    ).toEqual({ dueToday: 1, neverReviewed: 1, overdue: 1, total: 3 });
  });
});
