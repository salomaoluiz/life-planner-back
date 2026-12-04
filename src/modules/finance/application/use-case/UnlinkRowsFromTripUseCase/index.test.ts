import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

import {
  accessibleOwners,
  tripInput,
  tripRepositorySpies,
  tripRow,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { UnlinkRowsFromTripUseCase } from './index';

const repository = tripRepositorySpies();
const base = { accessibleOwners, actorUserId: 'user-1', rowId: 'row-1', trip: tripInput };
let setup: UnlinkRowsFromTripUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new UnlinkRowsFromTripUseCase(repository as never);
});

describe('UnlinkRowsFromTripUseCase (spec 144 rule 14)', () => {
  it('SHOULD unlink a single row WITHOUT a scope', async () => {
    repository.findRowById.mockResolvedValue(tripRow());

    await setup.execute(base);

    expect(repository.unlinkRow).toHaveBeenCalledWith('trip-1', 'row-1', TripUnlinkScope.ALL);
  });

  it('SHOULD pass the scope of a row of an installment plan', async () => {
    repository.findRowById.mockResolvedValue(
      tripRow({ installmentNumber: 3, installmentPlanId: 'plan-1' }),
    );

    await setup.execute({ ...base, scope: TripUnlinkScope.ONLY_THIS });

    expect(repository.unlinkRow).toHaveBeenCalledWith('trip-1', 'row-1', 'ONLY_THIS');
  });

  it.each([
    tripRow({ installmentNumber: 3, installmentPlanId: 'plan-1' }),
    tripRow({ occurrenceNumber: 2, recurrenceId: 'series-1' }),
  ])('SHOULD require the scope for a row of a plan or a series', async (row) => {
    repository.findRowById.mockResolvedValue(row);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.unlinkRow).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 WHEN the row is not linked to the trip', async () => {
    repository.findRowById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD answer 403 for the personal row of another member', async () => {
    repository.findRowById.mockResolvedValue(tripRow({ owner: OwnerType.USER, ownerId: 'user-2' }));

    await expect(setup.execute(base)).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.unlinkRow).not.toHaveBeenCalled();
  });
});
