import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  noticeBookingFixture,
  noticeTripFixture,
} from '@travel/domain/entity/mocks/tripNotice.fixture';
import { TripBookingKind } from '@travel/domain/enum';

import { TravelReminderSource } from './TravelReminderSource';

const findData = { execute: jest.fn() };
const findUsers = { execute: jest.fn() };
const setup = new TravelReminderSource(findData as never, findUsers as never);
const now = new Date('2027-02-09T22:00:00Z');
const user = {
  locale: 'pt-BR',
  quietEndMinute: 420,
  quietStartMinute: 1320,
  timeZone: 'America/Sao_Paulo',
  userId: 'user-1',
};

function data(bookings = [noticeBookingFixture()]) {
  findData.execute.mockResolvedValue({
    bookings,
    checklist: [],
    trips: [noticeTripFixture({ owner: OwnerType.USER })],
  });
}

beforeEach(() => jest.clearAllMocks());

describe('TravelReminderSource', () => {
  it('SHOULD ask the travel module for the candidate users of the window', async () => {
    findUsers.execute.mockResolvedValue(['u1']);

    await expect(setup.candidateUserIds(now)).resolves.toEqual(['u1']);
    expect(findUsers.execute).toHaveBeenCalledWith({ from: '2027-02-07', to: '2027-02-12' });
  });

  it('SHOULD plan the 24 h and 3 h flight reminders in the user time zone', async () => {
    data();

    const result = await setup.remind([user], now);

    expect(result.map((item) => item.item.snapshot.offsetKey)).toEqual(['FLIGHT_24H', 'FLIGHT_3H']);
    expect(result[0].fireAt.toISOString()).toBe('2027-02-09T23:10:00.000Z');
    expect(result[1].fireAt.toISOString()).toBe('2027-02-10T20:10:00.000Z');
    expect(result[0].item.snapshot.eventAt).toBe('2027-02-10T23:10:00.000Z');
    expect(result[0].item.sourceId).toBe('booking-1:START:FLIGHT_24H:20:10');
  });

  it('SHOULD drop the 24 h flight reminder inside the quiet hours and keep the 3 h one', async () => {
    data([noticeBookingFixture({ startTime: '23:00' })]);

    const result = await setup.remind([user], now);

    expect(result.map((item) => item.item.snapshot.offsetKey)).toEqual(['FLIGHT_3H']);
    expect(result[0].anticipated).toBe(false);
  });

  it('SHOULD move a 06:30 car pickup reminder to 21:55 of the evening before', async () => {
    data([
      noticeBookingFixture({
        kind: TripBookingKind.CAR_RENTAL,
        startDate: '2027-02-16',
        startTime: '06:30',
      }),
    ]);

    const [reminder] = await setup.remind([user], now);

    expect(reminder.anticipated).toBe(true);
    expect(reminder.fireAt.toISOString()).toBe('2027-02-16T00:55:00.000Z');
    expect(reminder.item.snapshot.anticipated).toBe(true);
  });

  it('SHOULD skip users it does not know and read nothing for no users', async () => {
    data();

    await expect(setup.remind([], now)).resolves.toEqual([]);
    expect(findData.execute).not.toHaveBeenCalled();
    await expect(setup.remind([{ ...user, userId: 'user-2' }], now)).resolves.toEqual([]);
  });
});
