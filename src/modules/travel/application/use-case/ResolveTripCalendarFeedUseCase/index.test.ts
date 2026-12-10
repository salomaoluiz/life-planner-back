import { NotFoundException } from '@nestjs/common';

import { CalendarTokenSigner, formatCalendarToken } from '@shared/infra/calendar-token';
import { envWith } from '@shared/infra/calendar-token/index.mocks';
import { feedFixture, feedRepositorySpies } from '@travel/domain/entity/mocks/calendar.fixture';

import { ResolveTripCalendarFeedUseCase } from './index';

const feeds = feedRepositorySpies();
const signer = new CalendarTokenSigner(envWith());
const setup = new ResolveTripCalendarFeedUseCase(feeds as never, signer);
const feed = feedFixture({ version: 2 });
const good = formatCalendarToken(feed.id, signer.sign(feed.id, 2));

beforeEach(() => {
  jest.resetAllMocks();
  feeds.findById.mockResolvedValue(feed);
});

describe('ResolveTripCalendarFeedUseCase', () => {
  it('SHOULD return the feed of a valid token', async () => {
    await expect(setup.execute({ token: good })).resolves.toEqual(feed);
  });

  it('SHOULD answer 404 for the token of an older version (after "Generate new link")', async () => {
    const old = formatCalendarToken(feed.id, signer.sign(feed.id, 1));

    await expect(setup.execute({ token: old })).rejects.toThrow(NotFoundException);
  });

  it.each(['', 'nodot', `${feed.id}.short`, 'not-a-uuid.abc'])(
    'SHOULD answer 404 for the malformed token %p without reading the database',
    async (token) => {
      await expect(setup.execute({ token })).rejects.toThrow(NotFoundException);
      expect(feeds.findById).not.toHaveBeenCalled();
    },
  );

  it('SHOULD answer 404 WHEN the feed is gone', async () => {
    feeds.findById.mockResolvedValue(null);

    await expect(setup.execute({ token: good })).rejects.toThrow(NotFoundException);
  });
});
