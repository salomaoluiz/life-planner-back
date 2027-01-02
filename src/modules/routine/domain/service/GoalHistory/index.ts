import { GOAL_CHART_DAYS } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';

export interface GoalSeriesDay {
  date: string;
  goal?: number;
  skipped?: true;
  total?: number;
}
export interface StoredGoalDay {
  date: string;
  goal: number;
  total: number;
}

// Spec 191 FR 20: the last 30 days (ending today) that were due, from `countFrom`. A skipped day has no total; a due day without a
// goal day row counts 0 against the current goal. The average is the mean total of the CLOSED (before today), non-skipped due days.
function series(input: {
  countFrom: string;
  currentGoal: number;
  days: StoredGoalDay[];
  dueDates: string[];
  skipped: ReadonlySet<string>;
  today: string;
}): { average?: number; days: GoalSeriesDay[] } {
  const from = addDays(input.today, -(GOAL_CHART_DAYS - 1));
  const stored = new Map(input.days.map((day) => [day.date, day]));
  const dates = [...new Set(input.dueDates)]
    .filter((date) => date >= from && date >= input.countFrom && date <= input.today)
    .sort();
  let closedSum = 0;
  let closedCount = 0;
  const days = dates.map((date): GoalSeriesDay => {
    if (input.skipped.has(date)) {
      return { date, skipped: true };
    }

    const day = stored.get(date);
    const total = day?.total ?? 0;

    if (date < input.today) {
      closedSum += total;
      closedCount += 1;
    }

    return { date, goal: day?.goal ?? input.currentGoal, total };
  });

  return closedCount === 0
    ? { days }
    : { average: Math.round((closedSum / closedCount) * 100) / 100, days };
}

export const GoalHistory = { series };
