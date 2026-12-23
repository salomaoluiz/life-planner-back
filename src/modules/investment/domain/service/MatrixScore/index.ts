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

// Spec 170 FR 1-7. Symmetric score: starts at 50, every YES adds and every NO subtracts the weight of its question
// (group weight divided by the questions of the group), UNKNOWN and blank are neutral but keep their weight in the
// denominator (the sum of the weights of the weighted groups). No weighted group: null. Eliminatory groups are a gate
// (a NO fails the asset, score 0, the formula value stays as `wouldBeScore`) and never enter the denominator.
export function computeMatrix(answers: ScoredAnswer[]): MatrixResult {
  const groups = new Map<string, Positioned>();
  const failing: Failing[] = [];
  const counts = new Map<string, number>();
  let answered = 0;

  for (const item of answers) {
    const key = groupKey(item);
    const group = groups.get(key) ?? {
      answered: 0,
      blank: 0,
      groupId: item.groupId,
      kind: item.groupKind,
      name: item.groupName,
      no: 0,
      position: item.groupPosition,
      unknown: 0,
      weight: item.groupWeight,
      yes: 0,
    };

    groups.set(key, group);
    counts.set(key, (counts.get(key) ?? 0) + 1);

    if (item.answer !== AnalysisAnswer.YES && item.answer !== AnalysisAnswer.NO) {
      group.blank += 1;
      group.unknown += item.answer === AnalysisAnswer.UNKNOWN ? 1 : 0;
      continue;
    }

    answered += 1;
    group.answered += 1;

    if (item.answer === AnalysisAnswer.YES) {
      group.yes += 1;
    } else {
      group.no += 1;

      if (item.groupKind !== AnalysisGroupKind.WEIGHTED) {
        failing.push({
          group: item.groupPosition,
          groupName: item.groupName,
          question: item.questionPosition,
          questionText: item.questionText,
        });
      }
    }
  }

  let totalWeight = 0;
  let balance = 0;

  for (const [key, group] of groups) {
    const weight = group.kind === AnalysisGroupKind.WEIGHTED ? (group.weight ?? 0) : 0;
    const questions = counts.get(key) ?? 0;

    if (weight <= 0 || questions === 0) {
      continue;
    }

    totalWeight += weight;
    balance += ((group.yes - group.no) * weight) / questions;
  }

  const weighted = totalWeight > 0 ? Math.round(50 + (50 * balance) / totalWeight + 1e-9) : null;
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
        no: group.no,
        unknown: group.unknown,
        weight: group.weight,
        yes: group.yes,
      })),
    score: failed ? 0 : weighted,
    total: answers.length,
    wouldBeScore: failed ? weighted : null,
  };
}

function groupKey(item: ScoredAnswer): string {
  return `${item.groupPosition}|${item.groupId ?? item.groupName}`;
}
