import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { EnsureTripNotIdeaUseCase } from './index';

const setup = new EnsureTripNotIdeaUseCase();

describe('EnsureTripNotIdeaUseCase', () => {
  it('SHOULD return the planned trip AND answer 422 TRIP_IS_IDEA for an idea', async () => {
    const trip = tripFixture();

    await expect(setup.execute({ trip })).resolves.toBe(trip);
    await expect(
      setup.execute({
        trip: tripFixture({ endDate: undefined, startDate: undefined, status: TripStatus.IDEA }),
      }),
    ).rejects.toMatchObject({ response: { code: 'TRIP_IS_IDEA' }, status: 422 });
  });
});
