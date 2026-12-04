import { MatrixGroupResult, ReviewAnswerEntity } from '@investment/domain/entity/AnalysisEntity';
import { computeMatrix } from '@investment/domain/service/MatrixScore';

export type HistoryAnswer = 'ABSENT' | 'BLANK' | 'NO' | 'UNKNOWN' | 'YES';
export interface HistoryCell {
  answer: HistoryAnswer;
  changed: boolean;
}
export interface HistoryColumn {
  byName: string;
  failed: boolean;
  note: null | string;
  perGroup: MatrixGroupResult[];
  reviewedOn: string;
  reviewId: string;
  score: null | number;
}
export interface HistoryFilters {
  changedOnly?: boolean;
  groupId?: string;
}
export interface HistoryGroupRow {
  cells: string[];
  groupId: null | string;
  kind: 'GROUP';
  name: string;
}
export interface HistoryQuestionRow {
  cells: HistoryCell[];
  kind: 'QUESTION';
  previousTexts: string[];
  questionId: null | string;
  text: string;
}
export interface HistoryReview {
  byName: string;
  failed: boolean;
  note: null | string;
  reviewedOn: string;
  reviewId: string;
  score: null | number;
}
export type HistoryRow = HistoryGroupRow | HistoryQuestionRow;

interface QuestionEntry {
  cells: Map<string, HistoryAnswer>;
  groupId: null | string;
  groupKey: string;
  groupName: string;
  groupPosition: number;
  questionId: null | string;
  questionPosition: number;
  texts: string[];
}

function answerOf(row: ReviewAnswerEntity): HistoryAnswer {
  return row.answer ?? 'BLANK';
}
function groupKeyOf(row: ReviewAnswerEntity): string {
  return row.groupId ?? `name:${row.groupName}`;
}
function questionKeyOf(row: ReviewAnswerEntity): string {
  return row.questionId ?? `snapshot:${groupKeyOf(row)}|${row.questionText}`;
}

// Spec 142 FR 20-21: the question × review grid of one page. `reviews` are the displayed columns, newest first;
// `baseline` is the review right after the page (older), used only to mark the `changed` cells of the oldest column.
export function buildGrid(
  reviews: HistoryReview[],
  baseline: HistoryReview | undefined,
  answers: ReviewAnswerEntity[],
  filters: HistoryFilters = {},
): { columns: HistoryColumn[]; rows: HistoryRow[] } {
  const ordered = baseline ? [...reviews, baseline] : reviews;
  const byReview = new Map<string, ReviewAnswerEntity[]>();

  answers.forEach((row) =>
    byReview.set(row.reviewId, [...(byReview.get(row.reviewId) ?? []), row]),
  );

  const entries = new Map<string, QuestionEntry>();

  // Newest first: the first snapshot met is the latest one, older texts become `previousTexts`.
  for (const review of ordered) {
    for (const row of byReview.get(review.reviewId) ?? []) {
      const key = questionKeyOf(row);
      const entry = entries.get(key) ?? {
        cells: new Map<string, HistoryAnswer>(),
        groupId: row.groupId,
        groupKey: groupKeyOf(row),
        groupName: row.groupName,
        groupPosition: row.groupPosition,
        questionId: row.questionId,
        questionPosition: row.questionPosition,
        texts: [],
      };

      entries.set(key, entry);
      entry.cells.set(review.reviewId, answerOf(row));

      if (!entry.texts.includes(row.questionText)) {
        entry.texts.push(row.questionText);
      }
    }
  }

  const columns: HistoryColumn[] = reviews.map((review) => ({
    byName: review.byName,
    failed: review.failed,
    note: review.note,
    perGroup: computeMatrix(byReview.get(review.reviewId) ?? []).perGroup,
    reviewedOn: review.reviewedOn,
    reviewId: review.reviewId,
    score: review.score,
  }));

  const sorted = [...entries.values()]
    .filter((entry) => filters.groupId === undefined || entry.groupId === filters.groupId)
    .sort((a, b) => a.groupPosition - b.groupPosition || a.questionPosition - b.questionPosition);
  const rows: HistoryRow[] = [];
  let current: string | undefined;

  for (const entry of sorted) {
    const cells = reviews.map((review, index) => toCell(entry, review, ordered.slice(index + 1)));

    if (filters.changedOnly && !cells.some((cell) => cell.changed)) {
      continue;
    }

    if (current !== entry.groupKey) {
      current = entry.groupKey;
      rows.push(groupRow(entry, columns));
    }

    rows.push({
      cells,
      kind: 'QUESTION',
      previousTexts: entry.texts.slice(1),
      questionId: entry.questionId,
      text: entry.texts[0] ?? '',
    });
  }

  return { columns, rows };
}

function groupRow(entry: QuestionEntry, columns: HistoryColumn[]): HistoryGroupRow {
  return {
    cells: columns.map((column) => {
      const group = column.perGroup.find(
        (item) => (item.groupId ?? `name:${item.name}`) === entry.groupKey,
      );

      return group ? `${group.yes}/${group.answered}` : '–';
    }),
    groupId: entry.groupId,
    kind: 'GROUP',
    name: entry.groupName,
  };
}
// `changed`: differs from the same question in the previous (older) review that has it; ABSENT never counts.
function toCell(entry: QuestionEntry, review: HistoryReview, older: HistoryReview[]): HistoryCell {
  const answer = entry.cells.get(review.reviewId);

  if (answer === undefined) {
    return { answer: 'ABSENT', changed: false };
  }

  const previous = older.map((item) => entry.cells.get(item.reviewId)).find(Boolean);

  return { answer, changed: previous !== undefined && previous !== answer };
}
