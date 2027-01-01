import { caller, compile, harness } from '@routine/application/use-case/pointsHarness.mocks';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetPointsRequestsToAnswerUseCase } from './index';

describe('GetPointsRequestsToAnswerUseCase', () => {
  let setup: GetPointsRequestsToAnswerUseCase;

  beforeEach(async () => {
    setup = await compile(GetPointsRequestsToAnswerUseCase);
  });

  it('SHOULD read ONE statement for the families of the user AND sum the requests to answer', async () => {
    harness.points.readHomePoints.mockResolvedValue([
      {
        earned: 1240,
        familyId: 'fam-1',
        goalPoints: 1500,
        goalReachedMonth: null,
        goalReward: 'Dinner out',
        toAnswer: 2,
      },
      {
        earned: 0,
        familyId: 'fam-old',
        goalPoints: null,
        goalReachedMonth: null,
        goalReward: null,
        toAnswer: 1,
      },
    ]);

    const result = await setup.execute({ ...caller, today: '2026-12-24' });

    expect(harness.points.readHomePoints).toHaveBeenCalledTimes(1);
    expect(harness.points.readHomePoints).toHaveBeenCalledWith({
      familyIds: ['fam-1', 'fam-old'],
      month: '2026-12',
      userId: 'user-1',
    });
    expect(result).toEqual({
      families: [
        {
          familyId: 'fam-1',
          goal: { earned: 1240, points: 1500, reached: false, reward: 'Dinner out' },
        },
        { familyId: 'fam-old' },
      ],
      requestsToAnswer: 3,
    });
  });

  it('SHOULD report the goal reached WHEN the month was stored as reached', async () => {
    harness.points.readHomePoints.mockResolvedValue([
      {
        earned: 1400,
        familyId: 'fam-1',
        goalPoints: 1500,
        goalReachedMonth: '2026-12',
        goalReward: 'Dinner out',
        toAnswer: 0,
      },
    ]);

    expect(
      (await setup.execute({ ...caller, today: '2026-12-24' })).families[0].goal?.reached,
    ).toBe(true);
  });

  it('SHOULD NOT read anything for a user without a family', async () => {
    const result = await setup.execute({
      accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
      today: '2026-12-24',
      userId: 'user-1',
    });

    expect(result).toEqual({ families: [], requestsToAnswer: 0 });
    expect(harness.points.readHomePoints).not.toHaveBeenCalled();
  });
});
