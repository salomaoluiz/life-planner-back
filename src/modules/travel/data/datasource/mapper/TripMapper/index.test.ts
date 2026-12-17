import { TripRow } from '@travel/data/repository/datasource/ITripDatasource';

import { toTripEntity } from './index';

const row = {
  closed_at: null,
  color: '#4F5BD5',
  created_at: new Date('2026-12-01T10:00:00.000Z'),
  creator_id: 'user-1',
  currency: 'EUR',
  destinations: [
    {
      country_code: 'PT',
      geo_elevation_m: null,
      geo_label: null,
      geo_latitude: null,
      geo_longitude: null,
      geo_resolved_at: null,
      geo_source_id: null,
      geo_status: 'PENDING',
      geo_timezone: null,
      id: 'd1',
      name: 'Lisbon',
      position: 0,
      trip_id: 't1',
    },
  ],
  duration_days: 10,
  end_date: new Date('2027-04-26T00:00:00.000Z'),
  estimate_amount: BigInt(900000),
  estimate_mode: 'PER_PERSON',
  icon: 'airplane',
  id: 't1',
  name: 'Portugal',
  notes: 'Cherry blossom',
  owner: 'FAMILY',
  owner_id: 'fam-1',
  start_date: new Date('2027-04-12T00:00:00.000Z'),
  status: 'PLANNING',
  status_changed_at: new Date('2026-12-01T10:00:00.000Z'),
  travelers: [
    {
      created_at: new Date(),
      former_member: false,
      id: 'a1',
      kind: 'MEMBER',
      name: null,
      position: 0,
      travel_mode_off: true,
      trip_id: 't1',
      user: { name: 'Test User' },
      user_id: 'user-1',
    },
    {
      created_at: new Date(),
      former_member: true,
      id: 'a2',
      kind: 'GUEST',
      name: 'Former',
      position: 1,
      travel_mode_off: false,
      trip_id: 't1',
      user: null,
      user_id: null,
    },
  ],
  updated_at: new Date(),
  when_month: 4,
  when_sort: 202804,
  when_year: 2028,
} as unknown as TripRow;

describe('toTripEntity', () => {
  it('SHOULD map the dates to ISO days, idea fields AND read a member name from the user, a guest name from the row', () => {
    expect(toTripEntity(row)).toEqual({
      closedAt: null,
      color: '#4F5BD5',
      createdAt: row.created_at,
      creatorId: 'user-1',
      currency: 'EUR',
      destinations: [
        { countryCode: 'PT', geo: null, geoStatus: 'PENDING', id: 'd1', name: 'Lisbon' },
      ],
      durationDays: 10,
      endDate: '2027-04-26',
      estimateAmount: 900000,
      estimateMode: 'PER_PERSON',
      icon: 'airplane',
      id: 't1',
      name: 'Portugal',
      notes: 'Cherry blossom',
      owner: 'FAMILY',
      ownerId: 'fam-1',
      startDate: '2027-04-12',
      status: 'PLANNING',
      statusChangedAt: row.status_changed_at,
      travelers: [
        {
          formerMember: false,
          id: 'a1',
          kind: 'MEMBER',
          name: 'Test User',
          travelModeOff: true,
          userId: 'user-1',
        },
        {
          formerMember: true,
          id: 'a2',
          kind: 'GUEST',
          name: 'Former',
          travelModeOff: false,
          userId: null,
        },
      ],
      whenMonth: 4,
      whenYear: 2028,
    });
  });

  it('SHOULD map an idea with no dates and no estimate (spec 164)', () => {
    const idea = toTripEntity({
      ...row,
      duration_days: null,
      end_date: null,
      estimate_amount: null,
      estimate_mode: null,
      notes: null,
      start_date: null,
      status: 'IDEA',
      when_month: null,
      when_year: null,
    } as unknown as TripRow);

    expect(idea).toMatchObject({ durationDays: null, notes: null, status: 'IDEA' });
    expect(idea).not.toHaveProperty('startDate');
    expect(idea).not.toHaveProperty('endDate');
    expect(idea.estimateAmount).toBeNull();
    expect(idea.estimateMode).toBeNull();
    expect(idea.whenMonth).toBeNull();
    expect(idea.whenYear).toBeNull();
  });

  it('SHOULD fall back to an empty name when the user is missing', () => {
    const orphan = {
      ...row,
      travelers: [{ ...row.travelers[0], user: null }],
    } as unknown as TripRow;

    expect(toTripEntity(orphan).travelers[0].name).toBe('');
  });

  it('SHOULD map the weather city of a destination (spec 158)', () => {
    const [destination] = toTripEntity({
      ...row,
      destinations: [
        {
          ...row.destinations[0],
          geo_elevation_m: 2,
          geo_label: 'Lisboa, Lisboa, Portugal',
          geo_latitude: 1,
          geo_longitude: 2,
          geo_resolved_at: new Date(),
          geo_source_id: BigInt(2267057),
          geo_status: 'RESOLVED',
          geo_timezone: 'Europe/Lisbon',
        },
      ],
    } as unknown as TripRow).destinations;

    expect(destination.geo).toEqual({
      elevation: 2,
      label: 'Lisboa, Lisboa, Portugal',
      latitude: 1,
      longitude: 2,
      sourceId: 2267057,
      timezone: 'Europe/Lisbon',
    });
  });
});
