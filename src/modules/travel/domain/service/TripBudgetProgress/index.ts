import { TripBudgetState } from '@travel/domain/enum';

// Spec 146 FR 8 to 11. Pure: BRL cents in, basis points out, no float math beyond one rounded division.
export interface BudgetFigures {
  estimated: number;
  planned: number;
  spent: number;
}
export interface BudgetLineInput {
  amount: number;
  categoryId: string;
  id: string;
  position: number;
}
export interface BudgetLineProgress extends BudgetFigures {
  amount: number;
  categoryId: string;
  childHint: string[];
  id: string;
  position: number;
  restOfSubtree: boolean;
  state: TripBudgetState;
  usedBp: number;
}
export interface BudgetOtherProgress extends BudgetFigures {
  amount: null | number;
  state: TripBudgetState;
  usedBp: null | number;
}
export interface BudgetProgress {
  lines: BudgetLineProgress[];
  other: BudgetOtherProgress;
  total: BudgetTotalProgress;
}
export interface BudgetRowSum {
  categoryId: null | string;
  estimated: number;
  planned: number;
  spent: number;
  // A system category (transfer fee, split adjustment...): the row always counts in Others.
  system: boolean;
}
export interface BudgetTotalProgress extends BudgetFigures {
  amount: number;
  remaining: number;
  state: TripBudgetState;
  usedBp: number;
}

const WARNING_PERCENT = 80;

export function budgetStateOf(used: number, amount: number): TripBudgetState {
  if (used > amount) {
    return TripBudgetState.OVER;
  }

  return used * 100 >= amount * WARNING_PERCENT ? TripBudgetState.WARNING : TripBudgetState.OK;
}

function usedBpOf(used: number, amount: number): number {
  return Math.max(0, Math.round((used * 10_000) / amount));
}

// The nearest ancestor-or-self of `categoryId` that has a line (the most specific line wins); `seen` keeps the walk
// finite on corrupted data.
export function lineCategoryOf(
  categoryId: string,
  lineCategories: Set<string>,
  parents: Map<string, null | string>,
): null | string {
  const seen = new Set<string>();
  let current: null | string | undefined = categoryId;

  while (current && !seen.has(current)) {
    if (lineCategories.has(current)) {
      return current;
    }

    seen.add(current);
    current = parents.get(current);
  }

  return null;
}
// The direct child of `lineCategoryId` on the way up from `categoryId`.
export function computeBudgetProgress(input: {
  lines: BudgetLineInput[];
  otherAmount: null | number;
  parents: Map<string, null | string>;
  rows: BudgetRowSum[];
}): BudgetProgress {
  const { lines, otherAmount, parents, rows } = input;
  const lineCategories = new Set(lines.map((line) => line.categoryId));
  const figures = new Map<string, BudgetFigures>(lines.map((line) => [line.categoryId, empty()]));
  const hints = new Map<string, Set<string>>(lines.map((line) => [line.categoryId, new Set()]));
  const others = empty();

  for (const row of rows) {
    const matched =
      row.categoryId && !row.system
        ? lineCategoryOf(row.categoryId, lineCategories, parents)
        : null;

    if (matched === null) {
      add(others, row);
      continue;
    }

    add(figures.get(matched) as BudgetFigures, row);

    const child = childOf(row.categoryId as string, matched, parents);

    if (child) {
      hints.get(matched)?.add(child);
    }
  }

  const nested = new Set<string>();

  for (const line of lines) {
    const parent = parents.get(line.categoryId);
    const ancestor = parent ? lineCategoryOf(parent, lineCategories, parents) : null;

    if (ancestor) {
      nested.add(ancestor);
    }
  }

  const lineProgress: BudgetLineProgress[] = lines.map((line) => {
    const figure = figures.get(line.categoryId) as BudgetFigures;
    const used = figure.spent + figure.planned;

    return {
      ...figure,
      amount: line.amount,
      categoryId: line.categoryId,
      childHint: [...(hints.get(line.categoryId) ?? [])],
      id: line.id,
      position: line.position,
      restOfSubtree: nested.has(line.categoryId),
      state: budgetStateOf(used, line.amount),
      usedBp: usedBpOf(used, line.amount),
    };
  });
  const total: BudgetFigures = empty();

  for (const line of lineProgress) {
    add(total, line);
  }

  add(total, others);

  const amount = lines.reduce((sum, line) => sum + line.amount, 0) + (otherAmount ?? 0);
  const totalUsed = total.spent + total.planned;
  const othersUsed = others.spent + others.planned;

  return {
    lines: lineProgress,
    other: {
      ...others,
      amount: otherAmount,
      state: otherAmount === null ? TripBudgetState.NONE : budgetStateOf(othersUsed, otherAmount),
      usedBp: otherAmount === null ? null : usedBpOf(othersUsed, otherAmount),
    },
    total: {
      ...total,
      amount,
      remaining: amount - totalUsed,
      state: budgetStateOf(totalUsed, amount),
      usedBp: usedBpOf(totalUsed, amount),
    },
  };
}

function add(target: BudgetFigures, row: BudgetFigures): void {
  target.estimated += row.estimated;
  target.planned += row.planned;
  target.spent += row.spent;
}
function childOf(
  categoryId: string,
  lineCategoryId: string,
  parents: Map<string, null | string>,
): null | string {
  const seen = new Set<string>();
  let current: string = categoryId;

  while (!seen.has(current)) {
    seen.add(current);

    const parent = parents.get(current);

    if (parent === lineCategoryId) {
      return current;
    }
    if (!parent) {
      return null;
    }

    current = parent;
  }

  return null;
}
function empty(): BudgetFigures {
  return { estimated: 0, planned: 0, spent: 0 };
}
