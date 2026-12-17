import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetTripCurrencyUseCase } from './index';

const trips = tripRepositorySpies();
const currency = {
  findPlan: jest.fn(),
  findWallets: jest.fn(),
};
const setup = new GetTripCurrencyUseCase(trips as never, currency as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const base = { accessibleOwners: owners, id: 'trip-1' };

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture({ currency: 'EUR' }));
  currency.findPlan.mockResolvedValue(null);
  currency.findWallets.mockResolvedValue([]);
});

describe('GetTripCurrencyUseCase (spec 162)', () => {
  it('SHOULD return the marks and the plan of a trip with a currency', async () => {
    await expect(setup.execute(base)).resolves.toMatchObject({ plan: null, wallets: [] });
  });

  it('SHOULD answer 422 TRIP_HAS_NO_CURRENCY WHEN the trip has no destination currency', async () => {
    trips.findById.mockResolvedValue(tripFixture({ currency: null }));

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_HAS_NO_CURRENCY' },
      status: 422,
    });
  });

  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(currency.findWallets).not.toHaveBeenCalled();
  });
});
