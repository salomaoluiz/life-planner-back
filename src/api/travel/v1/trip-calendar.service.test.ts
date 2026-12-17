import { NotFoundException } from '@nestjs/common';

import { CalendarTokenSigner } from '@shared/infra/calendar-token';
import { envWith } from '@shared/infra/calendar-token/index.mocks';
import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { feedFixture } from '@travel/domain/entity/mocks/calendar.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { buildTripCalendarEvents } from '@travel/domain/service/TripCalendarEvents';

import { slugify, TripCalendarService } from './trip-calendar.service';

function useCase() {
  return { execute: jest.fn() };
}
const uses = {
  build: useCase(),
  buildBooking: useCase(),
  create: useCase(),
  delete: useCase(),
  family: useCase(),
  get: useCase(),
  record: useCase(),
  resolve: useCase(),
  rotate: useCase(),
  update: useCase(),
};
const signer = new CalendarTokenSigner(envWith());
const env = {
  travelCalendarFeedMaxEvents: 1000,
  travelCalendarFeedRatePerHour: 2,
  travelCalendarGoogleSubscribeEnabled: false,
};
function setup() {
  return new TripCalendarService(
    uses.get as never,
    uses.create as never,
    uses.update as never,
    uses.rotate as never,
    uses.delete as never,
    uses.resolve as never,
    uses.record as never,
    uses.build as never,
    uses.buildBooking as never,
    uses.family as never,
    signer,
    env as never,
  );
}

const trip = tripFixture({ name: 'Lisboa e Porto' });
const feed = feedFixture();
const events = buildTripCalendarEvents({
  bookings: [bookingFixture()],
  categories: [],
  days: [],
  items: [],
  locale: 'pt-BR',
  options: { includeItinerary: true, includeTrip: true },
  places: [],
  trip,
});
const now = new Date('2027-01-01T12:00:00Z');

beforeEach(() => {
  jest.resetAllMocks();
  uses.family.execute.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);
  uses.build.execute.mockResolvedValue({ events, trip });
  uses.resolve.execute.mockResolvedValue(feed);
  uses.get.execute.mockResolvedValue({ feed, trip });
});

describe('slugify', () => {
  it.each([
    ['Lisboa e Porto', 'lisboa-e-porto'],
    ['Férias em São Paulo!', 'ferias-em-sao-paulo'],
    ['✈ ✈', 'x'],
  ])('SHOULD turn %p into %p', (name, expected) => {
    expect(slugify(name, 'x')).toBe(expected);
  });
});

describe('TripCalendarService links', () => {
  it('SHOULD return the link path with a token the signer verifies, never the secret', async () => {
    const state = await setup().get('user-1', 'trip-1');
    const token =
      state.feed?.path.replace('/api/v1/travel/calendar/', '').replace('.ics', '') ?? '';

    expect(token.startsWith(`${feed.id}.`)).toBe(true);
    expect(signer.verify(feed.id, feed.version, token.split('.')[1])).toBe(true);
    expect(state).toMatchObject({
      eventCount: events.length,
      subscribeTargets: { google: false },
    });
    expect(uses.build.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: 'USER', ownerId: 'user-1' },
          { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
        ],
        includeItinerary: true,
        maxEvents: 1000,
      }),
    );
  });

  it('SHOULD count with the defaults WHEN there is no link', async () => {
    uses.get.execute.mockResolvedValue({ feed: null, trip });

    await expect(setup().get('user-1', 'trip-1')).resolves.toMatchObject({ feed: null });
    expect(uses.build.execute).toHaveBeenCalledWith(
      expect.objectContaining({ includeItinerary: true, includeTrip: true, locale: 'pt-BR' }),
    );
  });

  it('SHOULD create, update and rotate with the caller and map the feed', async () => {
    uses.create.execute.mockResolvedValue(feed);
    uses.update.execute.mockResolvedValue(feedFixture({ includeTrip: false }));
    uses.rotate.execute.mockResolvedValue(feedFixture({ rotatedAt: now, version: 2 }));
    const service = setup();

    await expect(service.create('user-1', 'trip-1', { locale: 'en-US' })).resolves.toMatchObject({
      feed: { id: feed.id, lastFetchedAt: null, rotatedAt: null },
    });
    await expect(service.update('user-1', 'trip-1', { includeTrip: false })).resolves.toMatchObject(
      {
        feed: { includeTrip: false },
      },
    );
    await expect(service.rotate('user-1', 'trip-1')).resolves.toMatchObject({
      feed: { rotatedAt: now.toISOString() },
    });
    expect(uses.create.execute).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'en-US', tripId: 'trip-1', userId: 'user-1' }),
    );
  });

  it('SHOULD delete through the use case', async () => {
    await setup().remove('user-1', 'trip-1');

    expect(uses.delete.execute).toHaveBeenCalledWith(
      expect.objectContaining({ tripId: 'trip-1', userId: 'user-1' }),
    );
  });
});

describe('TripCalendarService files', () => {
  it('SHOULD build the trip download with the slug as the file name', async () => {
    const file = await setup().download('user-1', 'trip-1', {
      includeItinerary: true,
      includeTrip: true,
      locale: 'pt-BR',
    });

    expect(file.filename).toBe('lisboa-e-porto.ics');
    expect(file.body).toContain('X-WR-CALNAME:Lisboa e Porto · Life Planner');
    expect(file.body).toContain('BEGIN:VEVENT');
  });

  it('SHOULD build the booking download', async () => {
    uses.buildBooking.execute.mockResolvedValue({ booking: bookingFixture(), events });

    const file = await setup().bookingFile('user-1', 'book-1', 'en-US');

    expect(file.filename).toBe('hotel-alfama-lisboa.ics');
  });
});

describe('TripCalendarService.publicFeed', () => {
  it('SHOULD answer ok with a stable ETag, then 304 for the same ETag', async () => {
    const service = setup();
    const first = await service.publicFeed('token', undefined, now);

    expect(first.kind).toBe('ok');

    if (first.kind !== 'ok') {
      return;
    }

    const second = await service.publicFeed('token', first.etag, new Date(now.getTime() + 5000));

    expect(second).toEqual({ etag: first.etag, kind: 'notModified' });
    expect(first.file.body).toContain('DTSTAMP:20270101T120000Z');
    expect(uses.record.execute).toHaveBeenCalledWith({ feedId: feed.id, now });
  });

  it('SHOULD answer 429 with Retry-After from the third read of the hour', async () => {
    const service = setup();

    await service.publicFeed('token', undefined, now);
    await service.publicFeed('token', undefined, new Date(now.getTime() + 60_000));
    const limited = await service.publicFeed('token', undefined, new Date(now.getTime() + 120_000));

    expect(limited).toEqual({ kind: 'limited', retryAfter: 3480 });

    const later = await service.publicFeed('token', undefined, new Date(now.getTime() + 3_700_000));

    expect(later.kind).toBe('ok');
  });

  it('SHOULD answer notFound for a bad token or a trip nobody can read, and rethrow other errors', async () => {
    const service = setup();

    uses.resolve.execute.mockRejectedValueOnce(new NotFoundException());
    await expect(service.publicFeed('bad', undefined, now)).resolves.toEqual({ kind: 'notFound' });

    uses.build.execute.mockRejectedValueOnce(new NotFoundException());
    await expect(service.publicFeed('token', undefined, now)).resolves.toEqual({
      kind: 'notFound',
    });

    uses.build.execute.mockRejectedValueOnce(new Error('boom'));
    await expect(service.publicFeed('token', undefined, now)).rejects.toThrow('boom');
  });
});

describe('idea guard (spec 164 FR 22)', () => {
  const idea = tripFixture({
    endDate: undefined,
    startDate: undefined,
    status: 'IDEA' as never,
  });

  it('SHOULD refuse the private download of an idea with 422 TRIP_IS_IDEA', async () => {
    uses.build.execute.mockResolvedValue({ events: [], trip: idea });

    await expect(
      setup().download('user-1', 'trip-1', {
        includeItinerary: true,
        includeTrip: true,
        locale: 'pt-BR',
      }),
    ).rejects.toMatchObject({ response: { code: 'TRIP_IS_IDEA' }, status: 422 });
  });

  it('SHOULD answer the 153 empty 404 for an existing public link of an idea', async () => {
    uses.build.execute.mockResolvedValue({ events: [], trip: idea });

    await expect(setup().publicFeed('token', undefined, now)).resolves.toEqual({
      kind: 'notFound',
    });
    expect(uses.record.execute).not.toHaveBeenCalled();
  });
});
