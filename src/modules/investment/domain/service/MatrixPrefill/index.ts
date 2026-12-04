import { AnalysisAnswer } from '@investment/domain/enum';

export interface PrefillQuestion {
  id: string;
  previousAnswer: AnalysisAnswer | null;
}

// Spec 142 FR 18: each active question comes back with the answer of the latest review that has an answer row for its
// id (blank when none). `latest` maps question id → that answer (null = a blank row).
export function prefill<T extends { id: string }>(
  questions: T[],
  latest: Map<string, AnalysisAnswer | null>,
): ({ previousAnswer: AnalysisAnswer | null } & T)[] {
  return questions.map((question) => ({
    ...question,
    previousAnswer: latest.get(question.id) ?? null,
  }));
}
