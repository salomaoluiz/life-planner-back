import { AnalysisAnswer } from '@investment/domain/enum';
import { prefill } from '@investment/domain/service/MatrixPrefill';

describe('prefill', () => {
  it('uses the latest answer of each question and blank for a new one', () => {
    const result = prefill(
      [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }],
      new Map<string, AnalysisAnswer | null>([
        ['q1', AnalysisAnswer.YES],
        ['q2', null],
      ]),
    );

    expect(result).toEqual([
      { id: 'q1', previousAnswer: 'YES' },
      { id: 'q2', previousAnswer: null },
      { id: 'q3', previousAnswer: null },
    ]);
  });
});
