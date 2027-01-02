import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { SetRoutinePointsGoalUseCase } from './index';

const now = new Date('2026-12-24T12:00:00.000Z');
const base = {
  ...caller,
  familyId: 'fam-1',
  now,
  points: 1500,
  reward: ' Dinner out ',
  today: '2026-12-24',
};

describe('SetRoutinePointsGoalUseCase', () => {
  let setup: SetRoutinePointsGoalUseCase;

  beforeEach(async () => {
    setup = await compile(SetRoutinePointsGoalUseCase);
    harness.tx.setGoal.mockResolvedValue(
      settingsFixture({ goalPoints: 1500, goalReward: 'Dinner out' }),
    );
    harness.tx.monthEarned.mockResolvedValue(1240);
  });

  it('SHOULD store the trimmed goal under the lock WHEN the month is not reached', async () => {
    const result = await setup.execute(base);

    expect(harness.tx.setGoal).toHaveBeenCalledWith(
      { points: 1500, reward: 'Dinner out' },
      'user-1',
      now,
    );
    expect(result.goalReached).toBeUndefined();
    expect(harness.tx.markGoalReached).not.toHaveBeenCalled();
  });

  it('SHOULD mark the month reached AND report it WHEN the goal is lowered below the earned total', async () => {
    harness.tx.monthEarned.mockResolvedValue(1600);

    const result = await setup.execute(base);

    expect(harness.tx.markGoalReached).toHaveBeenCalledWith('2026-12');
    expect(result.goalReached).toEqual({
      earned: 1600,
      familyId: 'fam-1',
      goalPoints: 1500,
      month: '2026-12',
      reward: 'Dinner out',
    });
    expect(result.settings.goalReachedMonth).toBe('2026-12');
  });

  it('SHOULD NOT report again WHEN the month was already reached', async () => {
    harness.tx.monthEarned.mockResolvedValue(1600);
    harness.tx.setGoal.mockResolvedValue(
      settingsFixture({ goalPoints: 1500, goalReachedMonth: '2026-12', goalReward: 'Dinner out' }),
    );

    expect((await setup.execute(base)).goalReached).toBeUndefined();
  });

  it('SHOULD refuse while points are off AND an archived family', async () => {
    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'POINTS_DISABLED',
      status: 422,
    });
    expect(await failure(setup.execute({ ...base, familyId: 'fam-old' }))).toMatchObject({
      status: 422,
    });
  });

  it('SHOULD refuse an invalid goal before touching the database', async () => {
    await expect(setup.execute({ ...base, points: 0 })).rejects.toThrow();
    await expect(setup.execute({ ...base, points: 1_000_001 })).rejects.toThrow();
    await expect(setup.execute({ ...base, reward: '  ' })).rejects.toThrow();
    await expect(setup.execute({ ...base, reward: 'x'.repeat(81) })).rejects.toThrow();
    expect(harness.points.withLock).not.toHaveBeenCalled();
  });
});
