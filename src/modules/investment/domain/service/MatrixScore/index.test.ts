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

describe('computeMatrix', () => {
  it('weights the groups: 25 of 33 is 76', () => {
    const result = computeMatrix([
      ...rows('Fundamental', 0, AnalysisGroupKind.WEIGHTED, 1, [
        ...repeat(YES, 8),
        ...repeat(NO, 2),
      ]),
      ...rows('Qualitative', 1, AnalysisGroupKind.WEIGHTED, 2, [
        ...repeat(YES, 6),
        ...repeat(NO, 2),
      ]),
      ...rows('Sector', 2, AnalysisGroupKind.WEIGHTED, 1, [...repeat(YES, 5), ...repeat(NO, 2)]),
    ]);

    expect(result.score).toBe(76);
    expect(result.failed).toBe(false);
    expect(result.answered).toBe(25);
    expect(result.total).toBe(25);
    expect(result.perGroup.map((group) => `${group.yes}/${group.answered}`)).toEqual([
      '8/10',
      '6/8',
      '5/7',
    ]);
  });

  it('leaves UNKNOWN and blank out of the score and the counts', () => {
    const result = computeMatrix(
      rows('A', 0, AnalysisGroupKind.WEIGHTED, 1, [YES, AnalysisAnswer.UNKNOWN, null, NO]),
    );

    expect(result.score).toBe(50);
    expect(result.answered).toBe(2);
    expect(result.perGroup[0]).toMatchObject({ answered: 2, blank: 2, yes: 1 });
  });

  it('has no score when no weighted question was answered', () => {
    const result = computeMatrix(rows('A', 0, AnalysisGroupKind.WEIGHTED, 1, [null, null]));

    expect(result.score).toBeNull();
    expect(result.failed).toBe(false);
    expect(computeMatrix([]).score).toBeNull();
  });

  it('fails on a NO in an eliminatory group and keeps the weighted percentage as information', () => {
    const result = computeMatrix([
      ...rows('Gate', 0, AnalysisGroupKind.ELIMINATORY, null, [YES, NO]),
      ...rows('A', 1, AnalysisGroupKind.WEIGHTED, 2, [YES, YES, NO]),
    ]);

    expect(result.failed).toBe(true);
    expect(result.score).toBe(0);
    expect(result.wouldBeScore).toBe(67);
    expect(result.failingQuestions).toEqual([{ groupName: 'Gate', questionText: 'Gate 1' }]);
  });

  it('never changes the percentage because of an eliminatory group, and unknown does not fail', () => {
    const result = computeMatrix([
      ...rows('Gate', 0, AnalysisGroupKind.ELIMINATORY, null, [YES, AnalysisAnswer.UNKNOWN, null]),
      ...rows('A', 1, AnalysisGroupKind.WEIGHTED, 1, [YES, NO]),
    ]);

    expect(result.failed).toBe(false);
    expect(result.score).toBe(50);
    expect(result.wouldBeScore).toBeNull();
  });

  it('orders the failing questions by group and question position', () => {
    const result = computeMatrix([
      ...rows('Later', 3, AnalysisGroupKind.ELIMINATORY, null, [NO]),
      ...rows('First', 1, AnalysisGroupKind.ELIMINATORY, null, [YES, NO, NO]),
    ]);

    expect(result.failingQuestions.map((item) => item.questionText)).toEqual([
      'First 1',
      'First 2',
      'Later 0',
    ]);
  });

  it('groups rows without an id by name (a purged group keeps its snapshot)', () => {
    const result = computeMatrix(
      rows('Old', 0, AnalysisGroupKind.WEIGHTED, 1, [YES]).map((row) => ({
        ...row,
        groupId: null,
      })),
    );

    expect(result.perGroup[0]?.groupId).toBeNull();
  });
});
