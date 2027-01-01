import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import {
  redemptionFixture,
  settingsFixture,
} from '@routine/domain/entity/mocks/routinePoints.fixture';
import { RoutineRedemptionStatus } from '@routine/domain/enum';

import { RefuseRedemptionUseCase } from './index';

const now = new Date('2027-01-02T12:00:00.000Z');
// user-1 is the caller; the request below is from user-2, so user-1 may answer it.
const base = { ...caller, id: 'q-1', now, reason: '  not a good day ', resolverName: 'Ana' };

describe('RefuseRedemptionUseCase', () => {
  let setup: RefuseRedemptionUseCase;

  beforeEach(async () => {
    setup = await compile(RefuseRedemptionUseCase);
    harness.points.findRedemption.mockResolvedValue(redemptionFixture({ requestedById: 'user-2' }));
    harness.tx.findRedemption.mockResolvedValue(redemptionFixture({ requestedById: 'user-2' }));
    harness.tx.resolveRedemption.mockResolvedValue(redemptionFixture());
  });

  it('SHOULD resolve as REFUSED under the lock with who answered', async () => {
    await setup.execute(base);

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.resolveRedemption).toHaveBeenCalledWith('q-1', {
      refuseReason: 'not a good day',
      resolution: null,
      resolvedAt: now,
      resolvedById: 'user-1',
      resolvedByName: 'Ana',
      status: RoutineRedemptionStatus.REFUSED,
    });
  });

  it('SHOULD answer 403 NOT_ALLOWED_OWN_REQUEST to the requester', async () => {
    harness.tx.findRedemption.mockResolvedValue(redemptionFixture({ requestedById: 'user-1' }));

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'NOT_ALLOWED_OWN_REQUEST',
      status: 403,
    });
    expect(harness.tx.resolveRedemption).not.toHaveBeenCalled();
  });

  it('SHOULD answer 409 REDEMPTION_NOT_OPEN WHEN it was already answered', async () => {
    harness.tx.findRedemption.mockResolvedValue(
      redemptionFixture({ requestedById: 'user-2', status: RoutineRedemptionStatus.CANCELLED }),
    );

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'REDEMPTION_NOT_OPEN',
      status: 409,
    });
  });

  it('SHOULD answer 422 POINTS_DISABLED while off, 404 for a foreign OR gone request AND 422 for an archived family', async () => {
    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute(base))).toMatchObject({ code: 'POINTS_DISABLED' });

    harness.tx.getSettings.mockResolvedValue(settingsFixture());
    harness.tx.findRedemption.mockResolvedValue(null);

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });

    harness.points.findRedemption.mockResolvedValue(redemptionFixture({ familyId: 'fam-x' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });

    harness.points.findRedemption.mockResolvedValue(redemptionFixture({ familyId: 'fam-old' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 422 });
  });
});
