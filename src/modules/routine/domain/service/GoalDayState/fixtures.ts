import { RoutineMarkStatus } from '@routine/domain/enum';
import { GoalDayStateValue } from '@routine/domain/service/GoalDayState';

// Keep in step with the front mirror (`routineGoalDayState` fixtures).
export const DAY_STATE_CASES: {
  input: {
    dueDate: string;
    goal: number;
    mark: { status: RoutineMarkStatus } | null;
    today: string;
    total: number;
  };
  name: string;
  want: GoalDayStateValue;
}[] = [
  {
    input: { dueDate: '2027-01-04', goal: 8, mark: null, today: '2027-01-04', total: 5 },
    name: 'today below the goal',
    want: 'IN_PROGRESS',
  },
  {
    input: { dueDate: '2027-01-04', goal: 8, mark: null, today: '2027-01-04', total: 0 },
    name: 'today without entries',
    want: 'IN_PROGRESS',
  },
  {
    input: {
      dueDate: '2027-01-04',
      goal: 8,
      mark: { status: RoutineMarkStatus.DONE },
      today: '2027-01-04',
      total: 8,
    },
    name: 'today at the goal',
    want: 'DONE',
  },
  {
    input: { dueDate: '2027-01-03', goal: 8, mark: null, today: '2027-01-04', total: 5 },
    name: 'past day with entries',
    want: 'PARTIAL',
  },
  {
    input: { dueDate: '2027-01-03', goal: 8, mark: null, today: '2027-01-04', total: 0 },
    name: 'past day without entries',
    want: 'EMPTY',
  },
  {
    input: {
      dueDate: '2027-01-03',
      goal: 8,
      mark: { status: RoutineMarkStatus.SKIPPED },
      today: '2027-01-04',
      total: 8,
    },
    name: 'skipped wins over the total',
    want: 'SKIPPED',
  },
];
