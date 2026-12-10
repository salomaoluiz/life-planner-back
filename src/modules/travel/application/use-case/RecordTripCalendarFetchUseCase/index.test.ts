import { feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';

import { RecordTripCalendarFetchUseCase } from './index';

const feeds = feedRepositorySpies();
const setup = new RecordTripCalendarFetchUseCase(feeds as never);

describe('RecordTripCalendarFetchUseCase', () => {
  it('SHOULD only write WHEN the stored fetch is older than 10 minutes', async () => {
    const now = new Date('2027-01-01T12:00:00Z');

    await setup.execute({ feedId: 'f-1', now });

    expect(feeds.touchFetched).toHaveBeenCalledWith('f-1', now, new Date('2027-01-01T11:50:00Z'));
  });
});
