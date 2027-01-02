import { ROUTINE_POINTS_GOAL_MONTHS } from '@routine/domain/enum';
import { monthOf as monthOfDay } from '@routine/domain/service/LocalDay';

// Spec 189 FR 7: the month (`YYYY-MM`) of a point is the day the mark was done.
export function monthOf(doneOn: string): string {
  return monthOfDay(doneOn);
}
// FR 18: the points earned in `month` by everyone (rows carry the month of `done_on`).
export function goalEarned(rows: { month: string; points: number }[], month: string): number {
  return rows.reduce((sum, row) => (row.month === month ? sum + row.points : sum), 0);
}
// FR 19: true only when the month reaches the goal and was not already marked reached. A goal lowered mid-month calls this with
// `before === after`.
export function crossed(args: {
  after: number;
  before: number;
  goalPoints: null | number;
  month: string;
  reachedMonth: null | string;
}): boolean {
  const { after, goalPoints, month, reachedMonth } = args;

  return goalPoints !== null && reachedMonth !== month && after >= goalPoints;
}
// FR 18: "reached" for the current month is what was stored (an undo below the goal keeps it).
export function isReached(args: {
  earned: number;
  goalPoints: null | number;
  month: string;
  reachedMonth: null | string;
}): boolean {
  return (
    args.goalPoints !== null && (args.reachedMonth === args.month || args.earned >= args.goalPoints)
  );
}
// The last closed months before `current`, newest first.
export function closedMonths(
  current: string,
  count: number = ROUTINE_POINTS_GOAL_MONTHS,
): string[] {
  const [year, month] = current.split('-').map(Number);
  const months: string[] = [];

  for (let step = 1; step <= count; step += 1) {
    const index = year * 12 + (month - 1) - step;

    months.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`);
  }

  return months;
}
// The first day of the month after `month` (an exclusive bound for `done_on`).
export function nextMonthStart(month: string): string {
  const [year, value] = month.split('-').map(Number);
  const index = year * 12 + value;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`;
}
