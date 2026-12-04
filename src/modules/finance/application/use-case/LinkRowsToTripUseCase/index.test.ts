import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import {
  accessibleOwners,
  tripGroup,
  tripInput,
  tripRepositorySpies,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { LinkRowsToTripUseCase } from './index';

const repository = tripRepositorySpies();
const base = { accessibleOwners, actorUserId: 'user-1', trip: tripInput };
const plan = { groupId: 'g1', groupType: TripGroupType.INSTALLMENT_PLAN };
let setup: LinkRowsToTripUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new LinkRowsToTripUseCase(repository as never);
});

describe('LinkRowsToTripUseCase (spec 144 rules 2, 5, 13)', () => {
  it('SHOULD link the groups once each AND answer how many rows were linked', async () => {
    repository.findGroups.mockResolvedValue([tripGroup({ groupType: plan.groupType })]);
    repository.linkGroups.mockResolvedValue(11);

    await expect(setup.execute({ ...base, items: [plan, plan] })).resolves.toEqual({ linked: 11 });
    expect(repository.findGroups).toHaveBeenCalledWith([plan]);
    expect(repository.linkGroups).toHaveBeenCalledWith('trip-1', [plan]);
  });

  it('SHOULD answer 404 WHEN a group does not exist', async () => {
    repository.findGroups.mockResolvedValue([]);

    await expect(setup.execute({ ...base, items: [plan] })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.linkGroups).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the whole request with the reason of each refused group', async () => {
    repository.findGroups.mockResolvedValue([
      tripGroup({ groupId: 'ok' }),
      tripGroup({ groupId: 'locked', stockPurchase: true }),
      tripGroup({ groupId: 'other', owner: OwnerType.USER, ownerId: 'user-2' }),
    ]);

    const error = await setup
      .execute({
        ...base,
        items: ['ok', 'locked', 'other'].map((groupId) => ({
          groupId,
          groupType: TripGroupType.SINGLE,
        })),
      })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(error.getResponse()).toMatchObject({
      code: 'TRIP_LINK_NOT_ALLOWED',
      items: [
        { groupId: 'locked', reason: 'STOCK_PURCHASE' },
        { groupId: 'other', reason: 'OWNER_NOT_ALLOWED' },
      ],
    });
    expect(repository.linkGroups).not.toHaveBeenCalled();
  });

  it('SHOULD answer 409 WHEN a group got a trip meanwhile', async () => {
    repository.findGroups.mockResolvedValue([tripGroup({ groupType: plan.groupType })]);
    repository.linkGroups.mockResolvedValue(null);

    const error = await setup.execute({ ...base, items: [plan] }).catch((caught) => caught);

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code: 'TRIP_LINK_CONFLICT' });
  });

  it('SHOULD answer 422 WHEN the family of the trip is archived', async () => {
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        items: [plan],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repository.findGroups).not.toHaveBeenCalled();
  });
});
