import { AnalysisClassLink, AnalysisQuestionInput } from '@investment/domain/entity/AnalysisEntity';
import { AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';

// Spec 142 FR 1-2.
export const MAX_GROUPS_PER_OWNER = 50;
export const MAX_QUESTIONS_PER_GROUP = 40;
export const GROUP_NAME_MAX = 80;
export const QUESTION_TEXT_MAX = 300;
export const QUESTION_HINT_MAX = 500;

export const MATRIX_GROUP_NAME_IN_USE = 'MATRIX_GROUP_NAME_IN_USE';
export const MATRIX_GROUP_LIMIT = 'MATRIX_GROUP_LIMIT';
export const MATRIX_QUESTION_LIMIT = 'MATRIX_QUESTION_LIMIT';
export const MATRIX_GROUP_NOT_ALLOWED = 'MATRIX_GROUP_NOT_ALLOWED';
export const MATRIX_QUESTION_NOT_LINKED = 'MATRIX_QUESTION_NOT_LINKED';

// Names are unique per owner among non-archived groups, ignoring case.
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}
export function normalizeName(name: string): string {
  return name.trim();
}
export function normalizeQuestions(questions: AnalysisQuestionInput[]): AnalysisQuestionInput[] {
  return questions.map((question) => ({
    hint: question.hint?.trim() ? question.hint.trim() : null,
    id: question.id,
    text: question.text.trim(),
  }));
}
// An eliminatory group never carries a weight; a weighted one always does.
export function normalizeWeight(kind: AnalysisGroupKind, weight: null | number | undefined) {
  return kind === AnalysisGroupKind.ELIMINATORY ? null : (weight ?? null);
}
// One entry per class (the last wins), in a stable order.
export function isAllowedForClass(
  group: { classes: AnalysisClassLink[] },
  assetClass: InvestmentAssetClass,
): boolean {
  return group.classes.some((item) => item.assetClass === assetClass);
}
export function isDefaultForClass(
  group: { classes: AnalysisClassLink[] },
  assetClass: InvestmentAssetClass,
): boolean {
  return group.classes.some((item) => item.assetClass === assetClass && item.isDefault);
}
export function normalizeClasses(classes: AnalysisClassLink[]): AnalysisClassLink[] {
  const byClass = new Map<InvestmentAssetClass, AnalysisClassLink>();

  classes.forEach((item) => byClass.set(item.assetClass, item));

  return [...byClass.values()].sort((a, b) => a.assetClass.localeCompare(b.assetClass));
}
// FR 7 and 23: a name that exists gets " (copy)" (or the locale suffix), then " (copy) 2" and so on.
export function uniqueName(name: string, suffix: string, taken: Set<string>): string {
  const base = normalizeName(name).slice(0, GROUP_NAME_MAX);

  if (!taken.has(nameKey(base))) {
    return base;
  }

  const room = GROUP_NAME_MAX - suffix.length - 1;
  const root = base.slice(0, room);

  for (let index = 1; ; index += 1) {
    const candidate = `${root} ${suffix}${index === 1 ? '' : ` ${index}`}`.slice(0, GROUP_NAME_MAX);

    if (!taken.has(nameKey(candidate))) {
      return candidate;
    }
  }
}
