import {
  dailyCapacity,
  dateToDay,
  dayToDate,
  initialSpread,
  makeRandom,
  nextAfterReview,
  placeInLargestGap,
  postpone,
  respread,
  windowDays,
} from './index';

const TODAY = '2026-12-03';

function ids(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `asset-${index}`);
}

describe('ReviewSchedule', () => {
  describe('windowDays', () => {
    it('SHOULD count the calendar days of the window AND clamp the end of the month', () => {
      expect(windowDays('2026-12-03', 6)).toBe(182);
      expect(windowDays('2026-08-31', 6)).toBe(181);
      expect(windowDays('2026-08-31', 1)).toBe(30);
      expect(windowDays('2026-12-03', 24)).toBe(731);
    });
  });

  describe('dailyCapacity', () => {
    it('SHOULD be one while the assets fit the window AND grow after it', () => {
      expect(dailyCapacity(0, 181)).toBe(1);
      expect(dailyCapacity(181, 181)).toBe(1);
      expect(dailyCapacity(182, 181)).toBe(2);
    });
  });

  describe('initialSpread', () => {
    it('SHOULD give 24 assets 24 different days between tomorrow and the end of the window', () => {
      const w = windowDays(TODAY, 6);
      const result = initialSpread(ids(24), TODAY, w, makeRandom('seed'));
      const days = result.map((entry) => dateToDay(entry.date));

      expect(new Set(days).size).toBe(24);
      expect(Math.min(...days)).toBeGreaterThanOrEqual(dateToDay(TODAY) + 1);
      expect(Math.max(...days)).toBeLessThanOrEqual(dateToDay(TODAY) + w - 1);
    });

    it('SHOULD be reproducible for the same seed AND return nothing for no assets', () => {
      const w = windowDays(TODAY, 6);

      expect(initialSpread(ids(10), TODAY, w, makeRandom('a'))).toEqual(
        initialSpread(ids(10), TODAY, w, makeRandom('a')),
      );
      expect(initialSpread([], TODAY, w, makeRandom('a'))).toEqual([]);
    });

    it('SHOULD handle one asset', () => {
      const [entry] = initialSpread(['only'], TODAY, 181, makeRandom('x'));

      expect(entry?.assetId).toBe('only');
      expect(dateToDay(entry?.date ?? '')).toBeGreaterThan(dateToDay(TODAY));
    });

    it('SHOULD put at most ceil(N/W) assets on a day when N is larger than W', () => {
      const w = 30;
      const result = initialSpread(ids(70), TODAY, w, makeRandom('s'));
      const perDay = new Map<string, number>();

      result.forEach((entry) => perDay.set(entry.date, (perDay.get(entry.date) ?? 0) + 1));

      expect(result).toHaveLength(70);
      expect(Math.max(...perDay.values())).toBeLessThanOrEqual(dailyCapacity(70, w));
    });
  });

  describe('nextAfterReview', () => {
    it('SHOULD draw a free day inside [t + ceil(0.85 W), t + W]', () => {
      const w = 181;
      const low = dateToDay(TODAY) + Math.ceil(0.85 * w);

      for (let seed = 0; seed < 50; seed += 1) {
        const day = dateToDay(nextAfterReview(TODAY, w, [], makeRandom(`s${seed}`), 1));

        expect(day).toBeGreaterThanOrEqual(low);
        expect(day).toBeLessThanOrEqual(dateToDay(TODAY) + w);
      }
    });

    it('SHOULD never pick a taken day AND give two assets reviewed together different dates', () => {
      const w = 181;
      const rnd = makeRandom('same');
      const first = nextAfterReview(TODAY, w, [], rnd, 1);
      const second = nextAfterReview(TODAY, w, [first], rnd, 1);

      expect(second).not.toBe(first);
    });

    it('SHOULD fall back to the latest free day before the range when the range is full', () => {
      const w = 20;
      const low = dateToDay(TODAY) + Math.ceil(0.85 * w);
      const taken = [];

      for (let day = low; day <= dateToDay(TODAY) + w; day += 1) {
        taken.push(dayToDate(day));
      }

      expect(dateToDay(nextAfterReview(TODAY, w, taken, makeRandom('s'), 1))).toBe(low - 1);
    });

    it('SHOULD take the least busy day of the range when no day is free at all', () => {
      const w = 10;
      const taken: string[] = [];

      for (let day = dateToDay(TODAY) + 1; day <= dateToDay(TODAY) + w; day += 1) {
        taken.push(dayToDate(day), dayToDate(day));
      }

      taken.push(dayToDate(dateToDay(TODAY) + 9));

      const next = nextAfterReview(TODAY, w, taken, makeRandom('s'), 1);

      expect(dateToDay(next)).toBeGreaterThanOrEqual(dateToDay(TODAY) + Math.ceil(0.85 * w));
      expect(dateToDay(next)).toBeLessThanOrEqual(dateToDay(TODAY) + w);
    });
  });

  describe('postpone', () => {
    it('SHOULD take the first free day on or after max(today, date) + 7', () => {
      expect(postpone('2026-11-30', TODAY, [], 1)).toBe('2026-12-10');
      expect(postpone('2026-12-20', TODAY, [], 1)).toBe('2026-12-27');
      expect(postpone('2026-11-30', TODAY, ['2026-12-10', '2026-12-11'], 1)).toBe('2026-12-12');
    });
  });

  describe('placeInLargestGap', () => {
    it('SHOULD return the middle day of the longest run of free days', () => {
      const w = 31;
      const taken = [dayToDate(dateToDay(TODAY) + 5), dayToDate(dateToDay(TODAY) + 6)];

      // free: +1..+4 (4 days), +7..+30 (24 days) -> middle of +7..+30 is +18 (floor of 18.5)
      expect(dateToDay(placeInLargestGap(TODAY, w, taken, 1))).toBe(dateToDay(TODAY) + 18);
    });

    it('SHOULD pick the earliest gap on a tie AND the whole window when empty', () => {
      const w = 11;
      const base = dateToDay(TODAY);
      const taken = [dayToDate(base + 5)];

      // range +1..+10; free +1..+4 and +6..+10 -> longest is +6..+10 (5) -> +8
      expect(dateToDay(placeInLargestGap(TODAY, w, taken, 1))).toBe(base + 8);
      expect(dateToDay(placeInLargestGap(TODAY, w, [], 1))).toBe(base + 5);
    });
  });

  describe('respread', () => {
    it('SHOULD keep the relative order inside the new window AND avoid fixed dates', () => {
      const w = 90;
      const entries = [
        { assetId: 'c', nextReviewOn: '2027-04-01' },
        { assetId: 'a', nextReviewOn: '2027-01-10' },
        { assetId: 'b', nextReviewOn: '2027-02-10' },
      ];
      const fixed = ['2026-12-04'];
      const result = respread(entries, fixed, TODAY, w, makeRandom('r'));
      const byId = new Map(result.map((entry) => [entry.assetId, entry.date]));

      expect((byId.get('a') ?? '') < (byId.get('b') ?? '')).toBe(true);
      expect((byId.get('b') ?? '') < (byId.get('c') ?? '')).toBe(true);
      expect(result.map((entry) => entry.date)).not.toContain('2026-12-04');
      expect(dateToDay(byId.get('c') ?? '')).toBeLessThanOrEqual(dateToDay(TODAY) + w - 1);
    });
  });
});
