import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { SetTripWalletLeftoverKeptUseCase } from './index';

const trips = tripRepositorySpies();
const currency = { setLeftoverKept: jest.fn() };
const setup = new SetTripWalletLeftoverKeptUseCase(trips as never, currency as never);
const input = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  accountId: 'account-1',
  id: 'trip-1',
  kept: true,
  userId: 'user-1',
};

beforeEach(() => {
  jest.resetAllMocks();
  currency.setLeftoverKept.mockResolvedValue({ accountId: 'account-1' });
});

describe('SetTripWalletLeftoverKeptUseCase (spec 163 FR 17)', () => {
  it('SHOULD keep AND clear the leftover of a wallet', async () => {
    trips.findById.mockResolvedValue(tripFixture({ currency: 'EUR', status: TripStatus.DONE }));

    await setup.execute(input);
    await setup.execute({ ...input, kept: false });

    expect(currency.setLeftoverKept).toHaveBeenNthCalledWith(1, 'trip-1', 'account-1', 'user-1');
    expect(currency.setLeftoverKept).toHaveBeenNthCalledWith(2, 'trip-1', 'account-1', null);
  });

  it('SHOULD keep the closing refusal TRIP_CLOSING_NOT_AVAILABLE for an idea (spec 164)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({
        currency: 'EUR',
        endDate: undefined,
        startDate: undefined,
        status: TripStatus.IDEA,
      }),
    );

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_CLOSING_NOT_AVAILABLE' },
      status: 422,
    });
    expect(currency.setLeftoverKept).not.toHaveBeenCalled();
  });
});
