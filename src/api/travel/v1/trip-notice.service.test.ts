import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  noticeBookingFixture,
  noticeTripFixture,
} from '@travel/domain/entity/mocks/tripNotice.fixture';
import { TripBookingKind } from '@travel/domain/enum';

import { TripNoticeService } from './trip-notice.service';

const prefs = { execute: jest.fn() };
const settings = { execute: jest.fn() };
const access = { execute: jest.fn() };
const setMuted = { execute: jest.fn() };
const setup = new TripNoticeService(
  prefs as never,
  settings as never,
  access as never,
  setMuted as never,
);
const now = new Date('2027-02-08T12:00:00Z');

function settingsOf(overrides: Record<string, unknown> = {}, bookings = [noticeBookingFixture()]) {
  settings.execute.mockResolvedValue({
    bookings,
    muted: false,
    readOnly: false,
    trip: noticeTripFixture({ owner: OwnerType.USER }),
    ...overrides,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  access.execute.mockResolvedValue([{ archived: false, familyId: 'f1' }]);
  prefs.execute.mockResolvedValue({
    disabledFamilyIds: [],
    preferences: defaultPreferences('user-1'),
  });
});

describe('TripNoticeService (spec 157 FR 21)', () => {
  it('SHOULD list the next timed reminders with the local fire time and the title', async () => {
    settingsOf();

    const result = await setup.get('user-1', 'trip-1', now);

    expect(result.muted).toBe(false);
    expect(result.timeZone).toBe('America/Sao_Paulo');
    expect(result.types.TRAVEL_BOOKING).toBe(true);
    expect(result.upcoming.map((item) => item.offsetKey)).toEqual(['FLIGHT_24H', 'FLIGHT_3H']);
    expect(result.upcoming[0]).toMatchObject({
      anticipated: false,
      fireAtLocal: '2027-02-09T20:10',
      title: 'Voo amanhã: check-in online',
    });
  });

  it('SHOULD mark a reminder moved by the quiet hours and drop the 24 h flight one', async () => {
    settingsOf({}, [
      noticeBookingFixture({
        kind: TripBookingKind.CAR_RENTAL,
        startDate: '2027-02-16',
        startTime: '06:30',
      }),
      noticeBookingFixture({ id: 'late-flight', startDate: '2027-02-12', startTime: '23:00' }),
    ]);

    const result = await setup.get('user-1', 'trip-1', now);
    const pickup = result.upcoming.find((item) => item.offsetKey === 'CAR_PICKUP_2H');

    expect(pickup).toMatchObject({ anticipated: true, fireAtLocal: '2027-02-15T21:55' });
    expect(pickup?.subtitle).toBe('Aviso antecipado por causa do horário silencioso');
    expect(result.upcoming.map((item) => item.offsetKey)).not.toContain('FLIGHT_24H');
  });

  it('SHOULD list nothing when muted, when booking notices are off or the trip is cancelled', async () => {
    settingsOf({ muted: true });
    expect((await setup.get('user-1', 'trip-1', now)).upcoming).toEqual([]);

    settingsOf();
    prefs.execute.mockResolvedValue({
      disabledFamilyIds: [],
      preferences: { ...defaultPreferences('user-1'), disabledTypes: ['TRAVEL_BOOKING'] },
    });
    const off = await setup.get('user-1', 'trip-1', now);

    expect(off.upcoming).toEqual([]);
    expect(off.types.TRAVEL_BOOKING).toBe(false);

    prefs.execute.mockResolvedValue({
      disabledFamilyIds: [],
      preferences: defaultPreferences('user-1'),
    });
    settingsOf({ trip: noticeTripFixture({ status: 'CANCELLED' as never }) });
    expect((await setup.get('user-1', 'trip-1', now)).upcoming).toEqual([]);
  });

  it('SHOULD list nothing for a trip of a family the user turned off', async () => {
    settingsOf({ trip: noticeTripFixture({ owner: OwnerType.FAMILY, ownerId: 'f1' }) });
    prefs.execute.mockResolvedValue({
      disabledFamilyIds: ['f1'],
      preferences: defaultPreferences('user-1'),
    });

    expect((await setup.get('user-1', 'trip-1', now)).upcoming).toEqual([]);
  });

  it('SHOULD skip past events and the reminders of other travelers', async () => {
    settingsOf({}, [
      noticeBookingFixture({ startDate: '2027-02-01' }),
      noticeBookingFixture({ allTravelers: false, id: 'other', travelerIds: ['someone-else'] }),
    ]);

    expect((await setup.get('user-1', 'trip-1', now)).upcoming).toEqual([]);
  });

  it('SHOULD write the mute and answer with the fresh notices', async () => {
    settingsOf({ muted: true });

    const result = await setup.set('user-1', 'trip-1', true, now);

    expect(setMuted.execute).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'trip-1', muted: true, userId: 'user-1' }),
    );
    expect(result.muted).toBe(true);
  });
});
