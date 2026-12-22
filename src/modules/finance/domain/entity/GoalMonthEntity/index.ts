// Spec 168 FR 23: one row per goal and month from creation. `cameIn` is frozen on day 1 of the next month and is live
// (computed on read) for the current one.
class GoalMonthEntity {
  cameIn: null | number;
  goalId: string;
  // `YYYY-MM`
  month: string;
  needed: number;
  savedAtStart: number;
  skipped: boolean;

  constructor(params: {
    cameIn?: null | number;
    goalId: string;
    month: string;
    needed: number;
    savedAtStart: number;
    skipped?: boolean;
  }) {
    this.cameIn = params.cameIn ?? null;
    this.goalId = params.goalId;
    this.month = params.month;
    this.needed = params.needed;
    this.savedAtStart = params.savedAtStart;
    this.skipped = params.skipped ?? false;
  }
}

export default GoalMonthEntity;
