import { TripStatus } from '@travel/domain/enum';

import { buildCategoryRows, categoryKey, defaultSelection, markExtremes } from './index';

describe('categoryKey', () => {
  it('SHOULD ignore case, accents and spaces around', () => {
    expect(categoryKey('  Alimentação ')).toBe(categoryKey('alimentacao'));
    expect(categoryKey(null)).toBe('');
  });
});

describe('defaultSelection', () => {
  it('SHOULD pick the three done trips with the latest end date', () => {
    const trips = [
      { endDate: '2026-01-10', id: 'a', status: TripStatus.DONE },
      { endDate: '2026-05-10', id: 'b', status: TripStatus.DONE },
      { endDate: '2026-03-10', id: 'c', status: TripStatus.DONE },
      { endDate: '2025-03-10', id: 'd', status: TripStatus.DONE },
      { endDate: '2026-09-10', id: 'e', status: TripStatus.CANCELLED },
      { endDate: '2026-09-10', id: 'f', status: TripStatus.IN_PROGRESS },
    ];

    expect(defaultSelection(trips)).toEqual(['b', 'c', 'a']);
  });
});

describe('markExtremes', () => {
  it('SHOULD mark the lowest and the highest', () => {
    expect(markExtremes({ a: 3, b: 1, c: 9 })).toEqual({ highest: 'c', lowest: 'b' });
  });

  it('SHOULD skip nulls, single values and ties', () => {
    expect(markExtremes({ a: 3, b: null })).toBeNull();
    expect(markExtremes({ a: 3, b: 3 })).toBeNull();
  });
});

describe('buildCategoryRows', () => {
  it('SHOULD join names by key, sort by the sum and hide zero rows', () => {
    const rows = buildCategoryRows(
      [
        { amount: 500, name: 'Alimentação', tripId: 't1' },
        { amount: 900, name: 'alimentacao', tripId: 't2' },
        { amount: 100, name: 'Hotel', tripId: 't1' },
        { amount: 0, name: 'Zero', tripId: 't1' },
      ],
      { t1: 5, t2: 3 },
    );

    expect(rows.map((row) => row.name)).toEqual(['Alimentação', 'Hotel']);
    expect(rows[0]).toMatchObject({
      amounts: { t1: 500, t2: 900 },
      marks: { highest: 't2', lowest: 't1' },
      perDay: { t1: 100, t2: 300 },
    });
  });
});
