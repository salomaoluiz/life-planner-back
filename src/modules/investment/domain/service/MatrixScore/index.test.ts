import { AnalysisAnswer, AnalysisGroupKind } from '@investment/domain/enum';
import { computeMatrix } from '@investment/domain/service/MatrixScore';

const YES = AnalysisAnswer.YES;
const NO = AnalysisAnswer.NO;

function repeat(value: AnalysisAnswer | null, count: number): (AnalysisAnswer | null)[] {
  return Array.from({ length: count }, () => value);
}
function rows(
  name: string,
  position: number,
  kind: AnalysisGroupKind,
  weight: null | number,
  answers: (AnalysisAnswer | null)[],
) {
  return answers.map((answer, index) => ({
    answer,
    groupId: `g-${position}`,
    groupKind: kind,
    groupName: name,
    groupPosition: position,
    groupWeight: weight,
    questionPosition: index,
    questionText: `${name} ${index}`,
  }));
}

const U = AnalysisAnswer.UNKNOWN;
const W = AnalysisGroupKind.WEIGHTED;
const E = AnalysisGroupKind.ELIMINATORY;

// FR 6: group A weight 1 with 4 questions, group B weight 2 with 2 questions (total 3).
function reference(
  a: (AnalysisAnswer | null)[],
  b: (AnalysisAnswer | null)[],
  gate?: AnalysisAnswer[],
) {
  return computeMatrix([
    ...(gate ? rows('Gate', 2, E, null, gate) : []),
    ...rows('A', 0, W, 1, a),
    ...rows('B', 1, W, 2, b),
  ]);
}

describe('computeMatrix', () => {
  const blankA = repeat(null, 4);
  const blankB = repeat(null, 2);

  it.each([
    ['all blank', blankA, blankB, 50],
    ['one Yes in A', [YES, null, null, null], blankB, 54],
    ['one No in A', [NO, null, null, null], blankB, 46],
    ['one Yes in B', blankA, [YES, null], 67],
    ['one No in B', blankA, [NO, null], 33],
    ['all Yes', repeat(YES, 4), repeat(YES, 2), 100],
    ['all No', repeat(NO, 4), repeat(NO, 2), 0],
    ['A all Yes and B all No', repeat(YES, 4), repeat(NO, 2), 33],
  ])('reference value: %s is %i', (_name, a, b, expected) => {
    const result = reference(a, b);

    expect(result.score).toBe(expected);
    expect(result.failed).toBe(false);
    expect(result.wouldBeScore).toBeNull();
  });

  it.each([
    [blankA, blankB, 50],
    [[YES, null, null, null], blankB, 54],
    [repeat(YES, 4), repeat(NO, 2), 33],
  ])('an eliminatory No gives score 0 and keeps the formula as wouldBeScore', (a, b, expected) => {
    const result = reference(a, b, [YES, NO]);

    expect(result.failed).toBe(true);
    expect(result.score).toBe(0);
    expect(result.wouldBeScore).toBe(expected);
    expect(result.failingQuestions).toEqual([{ groupName: 'Gate', questionText: 'Gate 1' }]);
  });

  it('moves the score by the same amount for a Yes and for a No on the same question', () => {
    const base: (AnalysisAnswer | null)[][] = [
      [null, null, null, null],
      [YES, NO, U, null],
      [YES, YES, YES, null],
    ];

    for (const a of base) {
      const yes = reference([a[0] ?? null, a[1] ?? null, a[2] ?? null, YES], [YES, NO]).score ?? 0;
      const no = reference([a[0] ?? null, a[1] ?? null, a[2] ?? null, NO], [YES, NO]).score ?? 0;
      const neutral =
        reference([a[0] ?? null, a[1] ?? null, a[2] ?? null, U], [YES, NO]).score ?? 0;

      // The scores are rounded to integers, so the two steps may differ by one point at most.
      expect(Math.abs(yes - neutral - (neutral - no))).toBeLessThanOrEqual(1);
      expect(yes).toBeGreaterThan(neutral);
      expect(no).toBeLessThan(neutral);
    }
  });

  it('keeps UNKNOWN neutral and counts it apart from blank', () => {
    const result = computeMatrix(rows('A', 0, W, 1, [YES, U, null, NO]));

    expect(result.score).toBe(50);
    expect(result.answered).toBe(2);
    expect(result.total).toBe(4);
    expect(result.perGroup[0]).toMatchObject({ answered: 2, blank: 2, no: 1, unknown: 1, yes: 1 });
  });

  it('scores a group with weight and one question', () => {
    expect(computeMatrix(rows('A', 0, W, 3, [YES])).score).toBe(100);
    expect(computeMatrix(rows('A', 0, W, 3, [NO])).score).toBe(0);
  });

  it('has no score without a weighted group, and never divides by zero', () => {
    expect(computeMatrix([]).score).toBeNull();
    expect(computeMatrix(rows('Gate', 0, E, null, [YES, null])).score).toBeNull();
    expect(computeMatrix(rows('A', 0, W, 0, [YES, NO])).score).toBeNull();
    expect(computeMatrix(rows('A', 0, W, null, [YES])).score).toBeNull();
  });

  it('fails on an eliminatory No without weighted groups: score 0, no wouldBeScore', () => {
    const result = computeMatrix(rows('Gate', 0, E, null, [NO]));

    expect(result.failed).toBe(true);
    expect(result.score).toBe(0);
    expect(result.wouldBeScore).toBeNull();
  });

  it('does not fail on an eliminatory UNKNOWN or blank', () => {
    const result = computeMatrix([
      ...rows('Gate', 0, E, null, [YES, U, null]),
      ...rows('A', 1, W, 1, [YES, NO]),
    ]);

    expect(result.failed).toBe(false);
    expect(result.score).toBe(50);
    expect(result.wouldBeScore).toBeNull();
  });

  it('orders the failing questions by group and question position', () => {
    const result = computeMatrix([
      ...rows('Later', 3, E, null, [NO]),
      ...rows('First', 1, E, null, [YES, NO, NO]),
    ]);

    expect(result.failingQuestions.map((item) => item.questionText)).toEqual([
      'First 1',
      'First 2',
      'Later 0',
    ]);
  });

  it('groups rows without an id by name (a purged group keeps its snapshot)', () => {
    const result = computeMatrix(
      rows('Old', 0, W, 1, [YES]).map((row) => ({ ...row, groupId: null })),
    );

    expect(result.perGroup[0]?.groupId).toBeNull();
  });
});
