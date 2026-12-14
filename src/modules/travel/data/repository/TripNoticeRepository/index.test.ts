import { TripNoticeRepository } from './index';

const datasource = {
  deleteBudgetStatesOfMember: jest.fn(),
  findBookings: jest.fn(),
  findChecklist: jest.fn(),
  findReminderUserIds: jest.fn(),
  findTrips: jest.fn(),
  getBudgetStates: jest.fn(),
  isMuted: jest.fn(),
  saveBudgetState: jest.fn(),
  setMuted: jest.fn(),
};
const setup = new TripNoticeRepository(datasource as never);

beforeEach(() => jest.resetAllMocks());

describe('TripNoticeRepository', () => {
  it('SHOULD map the trips, bookings and checklist of one batched read', async () => {
    datasource.findTrips.mockResolvedValue([
      {
        destinations: [
          {
            country_code: 'PT',
            geo_elevation_m: 2,
            geo_label: 'Lisboa, Lisboa, Portugal',
            geo_latitude: '38.71667',
            geo_longitude: '-9.13333',
            geo_resolved_at: null,
            geo_source_id: BigInt(2267057),
            geo_status: 'RESOLVED',
            geo_timezone: 'Europe/Lisbon',
            id: 'd1',
            name: 'Lisboa',
            position: 0,
            trip_id: 't1',
          },
        ],
        end_date: new Date('2027-02-20T00:00:00Z'),
        id: 't1',
        name: 'Portugal',
        owner: 'USER',
        owner_id: 'u1',
        start_date: new Date('2027-02-10T00:00:00Z'),
        status: 'PLANNING',
        travelers: [
          { id: 'tr1', notifications_muted: true, travel_mode_off: false, user_id: 'u1' },
          { id: 'tr2', notifications_muted: false, travel_mode_off: false, user_id: null },
        ],
      },
    ]);
    datasource.findBookings.mockResolvedValue([
      {
        all_travelers: false,
        confirmation_code: 'ABC',
        currency: null,
        end_date: new Date('2027-02-12T00:00:00Z'),
        end_time: new Date('1970-01-01T09:30:00Z'),
        from_place: 'GRU',
        id: 'b1',
        kind: 'FLIGHT',
        pay_at_property: false,
        start_date: new Date('2027-02-10T00:00:00Z'),
        start_time: null,
        status: 'CONFIRMED',
        title: 'Flight',
        to_place: 'LIS',
        total_amount: BigInt(1000),
        travelers: [{ traveler_id: 'tr1' }],
        trip_id: 't1',
      },
    ]);
    datasource.findChecklist.mockResolvedValue([
      { days_before: 3, done_at: null, id: 'c1', title: 'Bank', traveler_id: null, trip_id: 't1' },
    ]);

    const data = await setup.findData(['u1'], '2027-02-01', '2027-02-24');

    expect(data.trips[0].destinations).toEqual([
      {
        countryCode: 'PT',
        geo: {
          elevation: 2,
          label: 'Lisboa, Lisboa, Portugal',
          latitude: 38.71667,
          longitude: -9.13333,
          sourceId: 2267057,
          timezone: 'Europe/Lisbon',
        },
        geoStatus: 'RESOLVED',
        id: 'd1',
        name: 'Lisboa',
      },
    ]);
    expect(data.trips[0].travelers).toEqual([
      { id: 'tr1', muted: true, travelModeOff: false, userId: 'u1' },
    ]);
    expect(data.bookings[0]).toMatchObject({
      endDate: '2027-02-12',
      endTime: '09:30',
      startTime: null,
      travelerIds: ['tr1'],
    });
    expect(data.checklist[0]).toMatchObject({ daysBefore: 3, id: 'c1' });
  });

  it('SHOULD skip the other reads when there is no trip', async () => {
    datasource.findTrips.mockResolvedValue([]);

    await expect(setup.findData(['u1'], 'a', 'b')).resolves.toEqual({
      bookings: [],
      checklist: [],
      trips: [],
    });
    expect(datasource.findBookings).not.toHaveBeenCalled();
  });

  it('SHOULD delegate the mute, the states and the member purge', async () => {
    datasource.setMuted.mockResolvedValue(1);
    datasource.getBudgetStates.mockResolvedValue([
      { total_state: 'OVER', trip_id: 't1', user_id: 'u1' },
    ]);
    datasource.isMuted.mockResolvedValue(false);
    datasource.deleteBudgetStatesOfMember.mockResolvedValue(2);

    await expect(setup.setMuted('t1', 'u1', true)).resolves.toBe(true);
    await expect(setup.getBudgetStates(['t1'], ['u1'])).resolves.toEqual([
      { state: 'OVER', tripId: 't1', userId: 'u1' },
    ]);
    await expect(setup.isMuted('t1', 'u1')).resolves.toBe(false);
    await setup.saveBudgetState('t1', 'u1', 'WARNING');
    await expect(setup.deleteBudgetStatesOfMember('u1', 'f1')).resolves.toBe(2);
    expect(datasource.saveBudgetState).toHaveBeenCalledWith('t1', 'u1', 'WARNING');
  });

  it('SHOULD say false when no traveler row was updated', async () => {
    datasource.setMuted.mockResolvedValue(0);

    await expect(setup.setMuted('t1', 'u1', true)).resolves.toBe(false);
  });

  it('SHOULD delegate the reminder user ids', async () => {
    datasource.findReminderUserIds.mockResolvedValue(['u1']);

    await expect(setup.findReminderUserIds('a', 'b')).resolves.toEqual(['u1']);
  });
});
