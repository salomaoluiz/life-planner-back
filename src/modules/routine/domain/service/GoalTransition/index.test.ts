import { RoutineMarkStatus } from '@routine/domain/enum';
import { GoalTransition } from '@routine/domain/service/GoalTransition';

const DONE = { status: RoutineMarkStatus.DONE };
const SKIPPED = { status: RoutineMarkStatus.SKIPPED };

describe('GoalTransition', () => {
  it.each([
    ['7 to 8 of 8 without a mark', { after: 8, before: 7, goal: 8, mark: null }, 'MARK_DONE'],
    ['1 to 9 of 8 without a mark', { after: 9, before: 1, goal: 8, mark: null }, 'MARK_DONE'],
    ['8 to 9 of 8 with DONE', { after: 9, before: 8, goal: 8, mark: DONE }, 'NONE'],
    ['goal 8 to 10 stays 8 with DONE', { after: 8, before: 8, goal: 10, mark: DONE }, 'UNDO_DONE'],
    ['8 to 7 of 8 with DONE', { after: 7, before: 8, goal: 8, mark: DONE }, 'UNDO_DONE'],
    ['8 to 7 of 8 without a mark', { after: 7, before: 8, goal: 8, mark: null }, 'NONE'],
    ['at the goal with SKIPPED', { after: 8, before: 7, goal: 8, mark: SKIPPED }, 'NONE'],
    ['below the goal with SKIPPED', { after: 3, before: 2, goal: 8, mark: SKIPPED }, 'NONE'],
  ])('answers %s', (_name, input, want) => {
    expect(GoalTransition.goalTransition(input)).toBe(want);
  });
});
