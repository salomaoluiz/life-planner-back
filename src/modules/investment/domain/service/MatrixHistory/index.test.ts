import { ReviewAnswerEntity } from '@investment/domain/entity/AnalysisEntity';
import { AnalysisAnswer, AnalysisGroupKind } from '@investment/domain/enum';
import { buildGrid, HistoryReview } from '@investment/domain/service/MatrixHistory';

function review(id: string, day: string): HistoryReview {
  return { byName: 'Ana', failed: false, note: null, reviewedOn: day, reviewId: id, score: 50 };
}
function row(
  reviewId: string,
  questionId: string,
  answer: AnalysisAnswer | null,
  overrides: Partial<ReviewAnswerEntity> = {},
): ReviewAnswerEntity {
  return {
    answer,
    groupId: 'g1',
    groupKind: AnalysisGroupKind.WEIGHTED,
    groupName: 'Brick',
    groupPosition: 0,
    groupWeight: 1,
    questionHint: null,
    questionId,
    questionPosition: Number(questionId.slice(1)),
    questionText: `Question ${questionId}`,
    reviewId,
    ...overrides,
  };
}

const NEW = review('r3', '2026-03-01');
const MID = review('r2', '2026-02-01');
const OLD = review('r1', '2026-01-01');

describe('buildGrid', () => {
  it('marks changed cells against the previous review that has the question', () => {
    const { columns, rows } = buildGrid([NEW, MID], OLD, [
      row('r3', 'q1', AnalysisAnswer.YES),
      row('r2', 'q1', AnalysisAnswer.NO),
      row('r1', 'q1', AnalysisAnswer.NO),
      row('r3', 'q2', AnalysisAnswer.YES),
      row('r2', 'q2', AnalysisAnswer.YES),
      row('r1', 'q2', AnalysisAnswer.YES),
    ]);

    expect(columns.map((column) => column.reviewId)).toEqual(['r3', 'r2']);
    expect(rows[0]).toMatchObject({ cells: ['2/2', '1/2'], kind: 'GROUP', name: 'Brick' });
    expect(rows[1]).toMatchObject({
      cells: [
        { answer: 'YES', changed: true },
        { answer: 'NO', changed: false },
      ],
      kind: 'QUESTION',
    });
    expect(rows[2]).toMatchObject({
      cells: [
        { answer: 'YES', changed: false },
        { answer: 'YES', changed: false },
      ],
    });
  });

  it('uses ABSENT for a question that did not exist and never counts it as a change', () => {
    const { rows } = buildGrid([NEW, MID], undefined, [
      row('r3', 'q1', AnalysisAnswer.YES),
      row('r3', 'q2', null),
      row('r2', 'q2', null),
    ]);

    expect(rows[1]).toMatchObject({
      cells: [
        { answer: 'YES', changed: false },
        { answer: 'ABSENT', changed: false },
      ],
    });
    expect(rows[2]).toMatchObject({ cells: [{ answer: 'BLANK' }, { answer: 'BLANK' }] });
  });

  it('keeps the latest text and lists the older ones as previous texts', () => {
    const { rows } = buildGrid([NEW, MID], undefined, [
      row('r3', 'q1', AnalysisAnswer.YES, { questionText: 'New text' }),
      row('r2', 'q1', AnalysisAnswer.YES, { questionText: 'Old text' }),
    ]);

    expect(rows[1]).toMatchObject({ previousTexts: ['Old text'], text: 'New text' });
  });

  it('orders by the latest group and question position and filters by group', () => {
    const answers = [
      row('r3', 'q2', AnalysisAnswer.YES, { groupId: 'g2', groupName: 'Paper', groupPosition: 1 }),
      row('r3', 'q1', AnalysisAnswer.YES),
      row('r3', 'q0', AnalysisAnswer.NO, { groupId: null, groupName: 'Gone', groupPosition: 2 }),
    ];
    const all = buildGrid([NEW], undefined, answers);

    expect(all.rows.filter((item) => item.kind === 'GROUP').map((item) => item.name)).toEqual([
      'Brick',
      'Paper',
      'Gone',
    ]);
    expect(buildGrid([NEW], undefined, answers, { groupId: 'g2' }).rows).toHaveLength(2);
  });

  it('keeps only the questions with a change and drops empty group headers', () => {
    const { rows } = buildGrid(
      [NEW, MID],
      undefined,
      [
        row('r3', 'q1', AnalysisAnswer.YES),
        row('r2', 'q1', AnalysisAnswer.NO),
        row('r3', 'q2', AnalysisAnswer.YES, {
          groupId: 'g2',
          groupName: 'Paper',
          groupPosition: 1,
        }),
        row('r2', 'q2', AnalysisAnswer.YES, {
          groupId: 'g2',
          groupName: 'Paper',
          groupPosition: 1,
        }),
      ],
      { changedOnly: true },
    );

    expect(rows.map((item) => item.kind)).toEqual(['GROUP', 'QUESTION']);
  });

  it('shows a dash for a group that a review did not have', () => {
    const { rows } = buildGrid([NEW, MID], undefined, [row('r3', 'q1', AnalysisAnswer.YES)]);

    expect(rows[0]).toMatchObject({ cells: ['1/1', '–'] });
  });
});
