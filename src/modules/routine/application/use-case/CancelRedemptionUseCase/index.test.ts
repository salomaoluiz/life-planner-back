import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { redemptionFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';
import { RoutineRedemptionStatus } from '@routine/domain/enum';

import { CancelRedemptionUseCase } from './index';

const now = new Date('2027-01-02T12:00:00.000Z');
const base = { ...caller, id: 'q-1', now };

describe('CancelRedemptionUseCase', () => {
  let setup: CancelRedemptionUseCase;

  beforeEach(async () => {
    setup = await compile(CancelRedemptionUseCase);
    harness.points.findRedemption.mockResolvedValue(redemptionFixture());
    harness.tx.findRedemption.mockResolvedValue(redemptionFixture());
    harness.tx.resolveRedemption.mockResolvedValue(redemptionFixture());
  });

  it('SHOULD let the requester cancel an open request under the family lock', async () => {
    await setup.execute(base);

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.resolveRedemption).toHaveBeenCalledWith('q-1', {
      refuseReason: null,
      resolution: null,
      resolvedAt: now,
      resolvedById: 'user-1',
      resolvedByName: 'Ana',
      status: RoutineRedemptionStatus.CANCELLED,
    });
  });

  it('SHOULD answer 403 to another member AND 409 WHEN the request is not open', async () => {
    harness.tx.findRedemption.mockResolvedValue(redemptionFixture({ requestedById: 'user-2' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 403 });

    harness.tx.findRedemption.mockResolvedValue(
      redemptionFixture({ status: RoutineRedemptionStatus.CONFIRMED }),
    );

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'REDEMPTION_NOT_OPEN',
      status: 409,
    });
  });

  it('SHOULD answer 404 for a foreign OR gone request AND 422 for an archived family', async () => {
    harness.points.findRedemption.mockResolvedValue(redemptionFixture({ familyId: 'fam-x' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });

    harness.points.findRedemption.mockResolvedValue(null);

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });

    harness.points.findRedemption.mockResolvedValue(redemptionFixture({ familyId: 'fam-old' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 422 });

    harness.points.findRedemption.mockResolvedValue(redemptionFixture());
    harness.tx.findRedemption.mockResolvedValue(null);

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });
  });
});
