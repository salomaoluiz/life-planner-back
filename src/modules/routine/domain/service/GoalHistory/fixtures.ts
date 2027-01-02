// Keep in step with the front mirror (`routineGoalHistory` fixtures).
export const HISTORY_CASE = {
  countFrom: '2026-12-01',
  currentGoal: 10,
  days: [
    { date: '2027-01-01', goal: 8, total: 8 },
    { date: '2027-01-02', goal: 8, total: 6 },
    { date: '2027-01-04', goal: 10, total: 3 },
  ],
  dueDates: ['2026-11-30', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
  skipped: new Set(['2027-01-03']),
  today: '2027-01-04',
};
