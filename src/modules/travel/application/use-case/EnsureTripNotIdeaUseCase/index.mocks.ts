import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

export const spies = {
  idea: tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
  planned: tripFixture(),
};
