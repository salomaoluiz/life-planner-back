import { insertAt, moveTo, placeByTime, reorder } from './index';

const day = [
  { id: 'a', startTime: null },
  { id: 'b', startTime: '09:00' },
  { id: 'c', startTime: null },
  { id: 'd', startTime: '14:00' },
];

describe('ItineraryOrder', () => {
  describe('placeByTime', () => {
    it('SHOULD go before the first item that starts later', () => {
      expect(placeByTime(day, '11:00', 4)).toBe(3);
      expect(placeByTime(day, '08:00', 4)).toBe(1);
    });

    it('SHOULD go after the last timed item when none starts later', () => {
      expect(placeByTime(day, '18:00', 0)).toBe(4);
    });

    it('SHOULD go after an item at the same time', () => {
      expect(placeByTime(day, '09:00', 4)).toBe(3);
    });

    it('SHOULD use the fallback when the day has no timed item or there is no start', () => {
      expect(placeByTime([{ id: 'a', startTime: null }], '10:00', 1)).toBe(1);
      expect(placeByTime(day, null, 2)).toBe(2);
      expect(placeByTime([], '10:00', 0)).toBe(0);
    });
  });

  it('SHOULD insert clamped to the list', () => {
    expect(insertAt(['a', 'b'], 'x', 1)).toEqual(['a', 'x', 'b']);
    expect(insertAt(['a'], 'x', 9)).toEqual(['a', 'x']);
    expect(insertAt(['a'], 'x', -3)).toEqual(['x', 'a']);
  });

  it('SHOULD accept only the exact set of ids on reorder', () => {
    expect(reorder(['a', 'b'], ['b', 'a'])).toEqual(['b', 'a']);
    expect(reorder(['a', 'b'], ['a'])).toBeNull();
    expect(reorder(['a', 'b'], ['a', 'c'])).toBeNull();
    expect(reorder(['a', 'b'], ['a', 'a'])).toBeNull();
  });

  it('SHOULD move between days and inside the same day', () => {
    expect(moveTo(['a', 'b'], ['c'], 'a', 1)).toEqual({ source: ['b'], target: ['c', 'a'] });
    const same = ['a', 'b', 'c'];

    expect(moveTo(same, same, 'a', 2).target).toEqual(['b', 'c', 'a']);
  });
});
