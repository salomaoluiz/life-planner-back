import {
  goalOf,
  historyGoalOf,
  toGoalDayOutput,
  toGoalOutput,
} from '@api/routine/v1/routine-goal-output';
import { goalDayFixture, goalFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { goalDayKey } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineGoalUnit } from '@routine/domain/enum';

const task = { goal: goalFixture(), id: 'task-1' };

describe('routine goal output', () => {
  it('SHOULD write the goal of a task with the step and the label only for CUSTOM', () => {
    expect(toGoalOutput(goalFixture())).toEqual({ amount: 8, step: 1, unit: 'GLASSES' });
    expect(
      toGoalOutput(
        goalFixture({
          amountCents: 250,
          stepCents: 50,
          unit: RoutineGoalUnit.CUSTOM,
          unitLabel: 'voltas',
        }),
      ),
    ).toEqual({ amount: 2.5, step: 0.5, unit: 'CUSTOM', unitLabel: 'voltas' });
  });

  it('SHOULD give a goal task its current goal with total 0 when the day has no row', () => {
    expect(goalOf(new Map(), task, '2026-12-23')).toEqual({
      goal: { goal: 8, step: 1, total: 0, unit: 'GLASSES' },
    });
  });

  it('SHOULD give the stored day its own goal, unit and last log, and a plain task nothing', () => {
    const days = new Map([
      [
        goalDayKey('task-1', '2026-12-23'),
        goalDayFixture({ goalCents: 1000, totalCents: 250, unit: RoutineGoalUnit.KM }),
      ],
    ]);

    expect(goalOf(days, task, '2026-12-23')).toEqual({
      goal: {
        goal: 10,
        lastLoggedAt: '2026-12-23T12:00:00.000Z',
        step: 1,
        total: 2.5,
        unit: 'KM',
      },
    });
    expect(goalOf(days, { goal: null, id: 'task-1' }, '2026-12-23')).toEqual({});
  });

  it('SHOULD show a 0 only on a closed due day of the history and keep a stored day of a removed goal', () => {
    expect(historyGoalOf(new Map(), task, '2026-12-22', '2026-12-23').goal?.total).toBe(0);
    expect(historyGoalOf(new Map(), task, '2026-12-23', '2026-12-23')).toEqual({});
    expect(
      historyGoalOf(
        new Map([[goalDayKey('task-1', '2026-12-22'), goalDayFixture({ dueDate: '2026-12-22' })]]),
        { goal: null, id: 'task-1' },
        '2026-12-22',
        '2026-12-23',
      ).goal,
    ).toMatchObject({ goal: 8, step: 1, total: 1 });
  });

  it('SHOULD write the day with its state and the label of a custom unit', () => {
    expect(
      toGoalDayOutput({
        canLog: true,
        day: goalDayFixture({ unit: RoutineGoalUnit.CUSTOM, unitLabel: 'séries' }),
        state: 'IN_PROGRESS',
      }),
    ).toMatchObject({ canLog: true, state: 'IN_PROGRESS', unit: 'CUSTOM', unitLabel: 'séries' });
  });
});
