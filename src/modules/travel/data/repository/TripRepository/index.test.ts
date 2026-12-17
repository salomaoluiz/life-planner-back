import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripRow } from '@travel/data/repository/datasource/ITripDatasource';
import { TripGroup, TripStatus } from '@travel/domain/enum';

import { TripRepository } from './index';

const datasource = {
  convertMembersToGuests: jest.fn(),
  count: jest.fn(),
  countIdeaBlockers: jest.fn(),
  countPlaces: jest.fn(),
  create: jest.fn(),
  deleteById: jest.fn(),
  deleteByOwner: jest.fn(),
  findActiveTravelModeTrips: jest.fn(),
  findById: jest.fn(),
  findByIds: jest.fn(),
  findGuestNames: jest.fn(),
  findHomeCandidates: jest.fn(),
  findLookups: jest.fn(),
  list: jest.fn(),
  listCandidates: jest.fn(),
  setHomeDismissed: jest.fn(),
  setTravelModeOff: jest.fn(),
  update: jest.fn(),
};
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

function row(id: string): TripRow {
  return {
    closed_at: null,
    color: '#4F5BD5',
    created_at: new Date('2026-12-01T10:00:00.000Z'),
    creator_id: null,
    currency: null,
    destinations: [],
    duration_days: null,
    end_date: new Date('2027-04-26T00:00:00.000Z'),
    estimate_amount: null,
    estimate_mode: null,
    icon: 'airplane',
    id,
    name: id,
    notes: null,
    owner: 'USER',
    owner_id: 'user-1',
    start_date: new Date('2027-04-12T00:00:00.000Z'),
    status: 'PLANNING',
    status_changed_at: new Date(),
    travelers: [],
    when_month: null,
    when_year: null,
  } as unknown as TripRow;
}

let setup: TripRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripRepository, { provide: 'ITripDatasource', useValue: datasource }],
  }).compile();

  setup = module.get(TripRepository);
});

describe('TripRepository', () => {
  it('SHOULD map the grouped counts to the four groups, 0 for the missing ones', async () => {
    datasource.count.mockResolvedValue([
      { count: 3, status: 'PLANNING' },
      { count: 1, status: 'IN_PROGRESS' },
      { count: 7, status: 'DONE' },
      { count: 2, status: 'IDEA' },
    ]);

    await expect(setup.count(owners)).resolves.toEqual({
      cancelled: 0,
      ideas: 2,
      inProgress: 1,
      past: 7,
      upcoming: 3,
    });
  });

  it('SHOULD cut the page at the limit AND tell when another page follows', async () => {
    datasource.list.mockResolvedValue([row('a'), row('b'), row('c')]);

    const page = await setup.list({
      cursor: '1:2027-04-01|x',
      group: TripGroup.CURRENT,
      includeCancelled: false,
      limit: 2,
      owners,
    });

    expect(page.hasMore).toBe(true);
    expect(page.items.map((trip) => trip.id)).toEqual(['a', 'b']);
    expect(datasource.list).toHaveBeenCalledWith({
      cursor: { date: '2027-04-01', id: 'x', rank: 1 },
      group: 'CURRENT',
      includeCancelled: false,
      limit: 2,
      owners,
    });

    datasource.list.mockResolvedValue([row('a')]);

    await expect(
      setup.list({ group: TripGroup.PAST, includeCancelled: true, limit: 2, owners }),
    ).resolves.toMatchObject({ hasMore: false });
    expect(datasource.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: undefined }),
    );
  });

  it('SHOULD map the rows of find, create AND update to entities', async () => {
    datasource.findById.mockResolvedValueOnce(row('a')).mockResolvedValueOnce(null);
    datasource.create.mockResolvedValue(row('b'));
    datasource.update.mockResolvedValue(row('c'));

    await expect(setup.findById('a')).resolves.toMatchObject({
      id: 'a',
      status: TripStatus.PLANNING,
    });
    await expect(setup.findById('missing')).resolves.toBeNull();
    await expect(setup.create({} as never, 'user-1')).resolves.toMatchObject({ id: 'b' });
    await expect(setup.update('c', {} as never, true)).resolves.toMatchObject({ id: 'c' });
    expect(datasource.create).toHaveBeenCalledWith({}, 'user-1');
    expect(datasource.update).toHaveBeenCalledWith('c', {}, true, undefined);
  });

  it('SHOULD map the places per trip AND forward the blocker counts (spec 164)', async () => {
    datasource.countPlaces.mockResolvedValue([
      { count: 3, trip_id: 't1' },
      { count: 1, trip_id: 't2' },
    ]);
    datasource.countIdeaBlockers.mockResolvedValue({ BUDGET: 1, EXPENSES: 3 });

    await expect(setup.countPlaces(['t1', 't2'])).resolves.toEqual({ t1: 3, t2: 1 });
    await expect(setup.countIdeaBlockers('t1')).resolves.toEqual({ BUDGET: 1, EXPENSES: 3 });
    expect(datasource.countPlaces).toHaveBeenCalledWith(['t1', 't2']);
    expect(datasource.countIdeaBlockers).toHaveBeenCalledWith('t1');
  });

  it('SHOULD map the lookups of the trips (spec 144)', async () => {
    datasource.findLookups.mockResolvedValue([
      {
        color: '#112233',
        icon: 'airplane',
        id: 't1',
        name: 'Lisbon',
        owner: 'FAMILY',
        owner_id: 'fam-1',
      },
    ]);

    await expect(setup.findLookups(['t1'])).resolves.toEqual([
      {
        color: '#112233',
        icon: 'airplane',
        id: 't1',
        name: 'Lisbon',
        owner: OwnerType.FAMILY,
        ownerId: 'fam-1',
      },
    ]);
    expect(datasource.findLookups).toHaveBeenCalledWith(['t1']);
  });

  it('SHOULD delegate the deletes, the conversion AND the guest names', async () => {
    datasource.deleteByOwner.mockResolvedValue(2);
    datasource.convertMembersToGuests.mockResolvedValue(1);
    datasource.findGuestNames.mockResolvedValue(['Marta']);

    await setup.deleteById('a');
    await expect(setup.deleteByOwner(OwnerType.FAMILY, 'fam-1')).resolves.toBe(2);
    await expect(setup.convertMembersToGuests('user-1', 'fam-1')).resolves.toBe(1);
    await expect(setup.findGuestNames(OwnerType.USER, 'user-1', 'Mar', 10)).resolves.toEqual([
      'Marta',
    ]);
    expect(datasource.deleteById).toHaveBeenCalledWith('a');
  });

  it('SHOULD map the active travel mode trips AND forward the flag write (spec 145)', async () => {
    datasource.findActiveTravelModeTrips.mockResolvedValue([row('t1')]);

    expect((await setup.findActiveTravelModeTrips('user-1')).map((trip) => trip.id)).toEqual([
      't1',
    ]);

    await setup.setTravelModeOff('t1', 'user-1', true);

    expect(datasource.setTravelModeOff).toHaveBeenCalledWith('t1', 'user-1', true);
  });

  it('SHOULD map the home candidates AND forward the dismissal write (spec 154)', async () => {
    datasource.findHomeCandidates.mockResolvedValue([
      {
        created_at: new Date('2027-01-01T00:00:00Z'),
        end_date: new Date('2027-04-21T00:00:00Z'),
        id: 't1',
        owner: 'USER',
        owner_id: 'user-1',
        start_date: new Date('2027-04-12T00:00:00Z'),
        status: 'IN_PROGRESS',
        travelers: [{ home_dismissed_at: new Date('2027-04-22T10:00:00Z') }],
      },
    ]);

    await expect(setup.findHomeCandidates('user-1', owners, '2027-04-22')).resolves.toEqual([
      {
        createdAt: new Date('2027-01-01T00:00:00Z'),
        dismissed: true,
        endDate: '2027-04-21',
        id: 't1',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        startDate: '2027-04-12',
        status: 'IN_PROGRESS',
      },
    ]);

    await setup.setHomeDismissed('t1', 'user-1', null);

    expect(datasource.setHomeDismissed).toHaveBeenCalledWith('t1', 'user-1', null);
  });

  it('SHOULD read trips by ids AND page the compare candidates with the past cursor (spec 148)', async () => {
    datasource.findByIds.mockResolvedValue([row('t1')]);
    datasource.listCandidates.mockResolvedValue([row('t1'), row('t2')]);

    expect((await setup.findByIds(['t1'])).map((trip) => trip.id)).toEqual(['t1']);

    const page = await setup.listCandidates({ cursor: '2027-04-01|t0', limit: 1, owners });

    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(1);
    expect(datasource.listCandidates).toHaveBeenCalledWith({
      cursor: { date: '2027-04-01', id: 't0' },
      limit: 1,
      owners,
    });

    await setup.listCandidates({ cursor: 'bad', limit: 1, owners });

    expect(datasource.listCandidates).toHaveBeenLastCalledWith({
      cursor: undefined,
      limit: 1,
      owners,
    });
  });
});
