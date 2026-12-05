export type BudgetRefusal = 'BUDGET_EMPTY' | 'DUPLICATE_CATEGORY';

// Spec 146 FR 1, 2: at least one line or an Others amount; one line per category.
export function checkBudget(input: {
  lines: { categoryId: string }[];
  otherAmount: null | number;
}): BudgetRefusal | null {
  if (input.lines.length === 0 && input.otherAmount === null) {
    return 'BUDGET_EMPTY';
  }
  if (new Set(input.lines.map((line) => line.categoryId)).size !== input.lines.length) {
    return 'DUPLICATE_CATEGORY';
  }

  return null;
}
