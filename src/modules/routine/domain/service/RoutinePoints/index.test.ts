import { forWeight, isPointsValue, pointsByWeight } from './index';

describe('RoutinePoints', () => {
  it('SHOULD map the weights 1 to 5 to 5, 10, 20, 35 AND 50 points', () => {
    expect([1, 2, 3, 4, 5].map((weight) => forWeight(weight, 2))).toEqual([5, 10, 20, 35, 50]);
  });

  it('SHOULD use the fallback weight WHEN the mark has none AND clamp a weight out of range', () => {
    expect(forWeight(null, 3)).toBe(20);
    expect(forWeight(9, 2)).toBe(50);
    expect(forWeight(0, 2)).toBe(5);
  });

  it('SHOULD expose the table by weight AND tell a valid value', () => {
    expect(pointsByWeight()).toEqual({ '1': 5, '2': 10, '3': 20, '4': 35, '5': 50 });
    expect(isPointsValue(35)).toBe(true);
    expect(isPointsValue(7)).toBe(false);
  });
});
