import {
  MatrixFailingQuestion,
  MatrixGroupResult,
  MatrixResult,
  NewReviewAnswer,
} from '@investment/domain/entity/AnalysisEntity';
import { AnalysisAnswer, AnalysisGroupKind } from '@investment/domain/enum';

interface Failing extends MatrixFailingQuestion {
  group: number;
  question: number;
}
type Positioned = { position: number } & MatrixGroupResult;
type ScoredAnswer = Pick<
  NewReviewAnswer,
  | 'answer'
  | 'groupId'
  | 'groupKind'
  | 'groupName'
  | 'groupPosition'
  | 'groupWeight'
  | 'questionPosition'
  | 'questionText'
>;

// Spec 142 FR 12-15. Only YES and NO count as answered: UNKNOWN and blank are left out of every number (they are
// "blank" in the group line). Eliminatory groups are a gate (a NO fails the asset) and never enter the percentage.
export function computeMatrix(answers: ScoredAnswer[]): MatrixResult {
  const groups = new Map<string, Positioned>();
  const failing: Failing[] = [];
  let yesWeight = 0;
  let answeredWeight = 0;
  let answered = 0;

  for (const item of answers) {
    const key = `${item.groupPosition}|${item.groupId ?? item.groupName}`;
    const group = groups.get(key) ?? {
      answered: 0,
      blank: 0,
      groupId: item.groupId,
      kind: item.groupKind,
      name: item.groupName,
      position: item.groupPosition,
      weight: item.groupWeight,
      yes: 0,
    };

    groups.set(key, group);

    if (item.answer !== AnalysisAnswer.YES && item.answer !== AnalysisAnswer.NO) {
      group.blank += 1;
      continue;
    }

    answered += 1;
    group.answered += 1;

    if (item.answer === AnalysisAnswer.YES) {
      group.yes += 1;
    }

    if (item.groupKind === AnalysisGroupKind.WEIGHTED) {
      const weight = item.groupWeight ?? 0;

      answeredWeight += weight;
      yesWeight += item.answer === AnalysisAnswer.YES ? weight : 0;
    } else if (item.answer === AnalysisAnswer.NO) {
      failing.push({
        group: item.groupPosition,
        groupName: item.groupName,
        question: item.questionPosition,
        questionText: item.questionText,
      });
    }
  }

  const weighted = answeredWeight > 0 ? Math.round((yesWeight / answeredWeight) * 100) : null;
  const failed = failing.length > 0;

  return {
    answered,
    failed,
    failingQuestions: failing
      .sort((a, b) => a.group - b.group || a.question - b.question)
      .map(({ groupName, questionText }) => ({ groupName, questionText })),
    perGroup: [...groups.values()]
      .sort((a, b) => a.position - b.position)
      .map((group) => ({
        answered: group.answered,
        blank: group.blank,
        groupId: group.groupId,
        kind: group.kind,
        name: group.name,
        weight: group.weight,
        yes: group.yes,
      })),
    score: failed ? 0 : weighted,
    total: answers.length,
    wouldBeScore: failed ? weighted : null,
  };
}
