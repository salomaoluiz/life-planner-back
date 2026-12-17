import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';
import { TripWrite } from '@travel/domain/repository';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const ownerWhere = {
  OR: [
    { owner: 'USER', owner_id: 'user-1' },
    { owner: 'FAMILY', owner_id: 'fam-1' },
  ],
};
const write: TripWrite = {
  color: '#4F5BD5',
  currency: 'EUR',
  destinations: [{ countryCode: 'PT', name: 'Lisbon' }],
  durationDays: null,
  endDate: '2027-04-26',
  estimateAmount: null,
  estimateMode: null,
  icon: 'airplane',
  name: 'Portugal',
  notes: null,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  startDate: '2027-04-12',
  status: 'PLANNING' as never,
  travelers: [
    { kind: TripTravelerKind.MEMBER, userId: 'user-1' },
    { kind: TripTravelerKind.GUEST, name: 'Ana' },
  ],
  whenMonth: null,
  whenYear: null,
};

describe('TripDatasource', () => {
  it('SHOULD create the trip with its destinations and travelers in one nested write', async () => {
    const datasource = await setup();

    spies.tripCreate.mockResolvedValue({ id: 't-1' });

    await expect(datasource.create(write, 'user-1')).resolves.toEqual({ id: 't-1' });
    expect(spies.tripCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          creator_id: 'user-1',
          destinations: { create: [{ country_code: 'PT', name: 'Lisbon', position: 0 }] },
          end_date: new Date('2027-04-26T00:00:00.000Z'),
          travelers: {
            create: [
              { former_member: false, kind: 'MEMBER', name: null, position: 0, user_id: 'user-1' },
              { kind: 'GUEST', name: 'Ana', position: 1, user_id: null },
            ],
          },
        }),
      }),
    );
  });

  it('SHOULD update the trip, replace the destinations AND reconcile the travelers by id', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });

    await datasource.update(
      't-1',
      {
        ...write,
        travelers: [
          { id: 'tr-1', kind: TripTravelerKind.GUEST, name: 'Ana' },
          { kind: TripTravelerKind.GUEST, name: 'Maria' },
        ],
      },
      true,
    );

    expect(spies.tripUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status_changed_at: expect.any(Date) }),
        where: { id: 't-1' },
      }),
    );
    expect(spies.destinationDeleteMany).toHaveBeenCalledWith({
      where: { id: { notIn: [] }, trip_id: 't-1' },
    });
    expect(spies.destinationCreate).toHaveBeenCalledWith({
      data: { country_code: 'PT', name: 'Lisbon', position: 0, trip_id: 't-1' },
    });
    expect(spies.travelerDeleteMany).toHaveBeenCalledWith({
      where: { id: { notIn: ['tr-1'] }, trip_id: 't-1' },
    });
    expect(spies.travelerUpdate).toHaveBeenCalledWith({
      data: { kind: 'GUEST', name: 'Ana', position: 0, user_id: null },
      where: { id: 'tr-1' },
    });
    expect(spies.travelerCreate).toHaveBeenCalledWith({
      data: { kind: 'GUEST', name: 'Maria', position: 1, trip_id: 't-1', user_id: null },
    });
  });

  it('SHOULD clear a currency plan kept in another currency WHEN the trip has a currency (spec 162 FR 1)', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });

    await datasource.update('t-1', { ...write, currency: 'EUR' }, false);

    expect(spies.currencyPlanDeleteMany).toHaveBeenCalledWith({
      where: { currency: { not: 'EUR' }, trip_id: 't-1' },
    });

    spies.currencyPlanDeleteMany.mockClear();
    await datasource.update('t-1', { ...write, currency: null }, false);
    expect(spies.currencyPlanDeleteMany).not.toHaveBeenCalled();
  });

  it('SHOULD clear the Home dismissal of every traveler WHEN the status changes to IN_PROGRESS or PLANNING (spec 154 FR 16)', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });

    await datasource.update('t-1', { ...write, status: TripStatus.IN_PROGRESS }, true);

    expect(spies.travelerUpdateMany).toHaveBeenCalledWith({
      data: { home_dismissed_at: null },
      where: { trip_id: 't-1' },
    });

    spies.travelerUpdateMany.mockClear();

    await datasource.update('t-1', { ...write, status: TripStatus.DONE }, true);
    await datasource.update('t-1', { ...write, status: TripStatus.PLANNING }, false);

    expect(spies.travelerUpdateMany).not.toHaveBeenCalled();
  });

  it('SHOULD keep the destinations that come with an id (parking positions first), create the new and remove the rest', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });
    spies.destinationFindMany.mockResolvedValue([
      { country_code: 'PT', id: 'd-1', name: 'Lisbon' },
      { country_code: 'PT', id: 'd-2', name: ' porto ' },
    ]);

    await datasource.update(
      't-1',
      {
        ...write,
        destinations: [
          { countryCode: 'PT', id: 'd-2', name: 'Porto' },
          { countryCode: 'PT', id: 'd-1', name: 'Lisbon' },
          { countryCode: 'ES', id: 'not-of-this-trip', name: 'Madrid' },
        ],
      },
      false,
    );

    expect(spies.destinationFindMany).toHaveBeenCalledWith({
      select: { country_code: true, id: true, name: true },
      where: { id: { in: ['d-2', 'd-1', 'not-of-this-trip'] }, trip_id: 't-1' },
    });
    expect(spies.destinationDeleteMany).toHaveBeenCalledWith({
      where: { id: { notIn: ['d-1', 'd-2'] }, trip_id: 't-1' },
    });
    expect(spies.destinationUpdate.mock.calls.map((call) => call[0])).toEqual([
      { data: { position: 1000 }, where: { id: 'd-2' } },
      { data: { position: 1001 }, where: { id: 'd-1' } },
      { data: { country_code: 'PT', name: 'Porto', position: 0 }, where: { id: 'd-2' } },
      { data: { country_code: 'PT', name: 'Lisbon', position: 1 }, where: { id: 'd-1' } },
    ]);
    expect(spies.destinationCreate).toHaveBeenCalledWith({
      data: { country_code: 'ES', name: 'Madrid', position: 2, trip_id: 't-1' },
    });
  });

  it('SHOULD send the destination back to PENDING WHEN its name or country changes AND keep the city otherwise (spec 158)', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });
    spies.destinationFindMany.mockResolvedValue([
      { country_code: 'PT', id: 'd-1', name: 'Porto' },
      { country_code: 'PT', id: 'd-2', name: 'Faro' },
      { country_code: 'PT', id: 'd-3', name: 'Lisboa' },
    ]);

    await datasource.update(
      't-1',
      {
        ...write,
        destinations: [
          { countryCode: 'PT', id: 'd-1', name: 'Coimbra' },
          { countryCode: 'ES', id: 'd-2', name: 'Faro' },
          { countryCode: 'PT', id: 'd-3', name: 'lisboa ' },
        ],
      },
      false,
    );

    const writes = spies.destinationUpdate.mock.calls
      .map((call) => call[0])
      .filter((call) => call.data.name !== undefined);
    const reset = {
      geo_elevation_m: null,
      geo_label: null,
      geo_latitude: null,
      geo_longitude: null,
      geo_resolved_at: null,
      geo_source_id: null,
      geo_status: 'PENDING',
      geo_timezone: null,
    };

    expect(writes[0].data).toMatchObject({ ...reset, name: 'Coimbra' });
    expect(writes[1].data).toMatchObject({ ...reset, country_code: 'ES' });
    expect(writes[2].data.geo_status).toBeUndefined();
  });

  describe('moving a personal trip to a family (spec 149)', () => {
    const personal = {
      color: '#111111',
      icon: 'food',
      id: 'c-1',
      name: 'Comida',
      name_key: 'comida',
      owner: 'USER',
      suggestion_key: 'FOOD',
    };
    const move = { ...write, owner: OwnerType.FAMILY, ownerId: 'fam-1' };

    it('SHOULD point the places at the family category with the same normalized name', async () => {
      const datasource = await setup();

      spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
      spies.placeFindMany.mockResolvedValue([{ category: personal }, { category: null }]);
      spies.placeCategoryFindFirst.mockResolvedValue({ id: 'fc-1' });

      await datasource.update('t-1', move, false);

      expect(spies.placeCategoryCreate).not.toHaveBeenCalled();
      expect(spies.placeUpdateMany).toHaveBeenCalledWith({
        data: { category_id: 'fc-1' },
        where: { category_id: 'c-1', trip_id: 't-1' },
      });
    });

    it('SHOULD copy the category into the family WHEN it has none, dropping a suggestion key the family already holds', async () => {
      const datasource = await setup();

      spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
      spies.placeFindMany.mockResolvedValue([{ category: personal }]);
      spies.placeCategoryFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'taken' });
      spies.placeCategoryCreate.mockResolvedValue({ id: 'fc-2' });

      await datasource.update('t-1', move, false);

      expect(spies.placeCategoryCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ owner: 'FAMILY', owner_id: 'fam-1', suggestion_key: null }),
      });
      expect(spies.placeUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { category_id: 'fc-2' } }),
      );
    });

    it('SHOULD leave the categories alone WHEN the trip does not move to a family', async () => {
      const datasource = await setup();

      spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
      await datasource.update('t-1', write, false);

      expect(spies.placeFindMany).not.toHaveBeenCalled();
    });
  });

  it('SHOULD drop the budget lines outside the kept categories AND an empty budget WHEN the trip moves', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });

    await datasource.update('t-1', write, false, ['cat-1']);

    expect(spies.budgetLineDeleteMany).toHaveBeenCalledWith({
      where: { category_id: { notIn: ['cat-1'] }, trip_id: 't-1' },
    });
    expect(spies.budgetDeleteMany).toHaveBeenCalledWith({
      where: { lines: { none: {} }, other_amount: null, trip_id: 't-1' },
    });
  });

  it('SHOULD keep status_changed_at when the status did not change', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1' });
    await datasource.update('t-1', write, false);

    expect(spies.tripUpdate.mock.calls[0][0].data).not.toHaveProperty('status_changed_at');
  });

  it('SHOULD list CURRENT as IN_PROGRESS first and page after the cursor of a trip in progress', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([]);
    await datasource.list({
      cursor: { date: '2027-04-12', id: 'x', rank: 0 },
      group: TripGroup.CURRENT,
      includeCancelled: false,
      limit: 30,
      owners,
    });

    const args = spies.tripFindMany.mock.calls[0][0];

    expect(args.take).toBe(31);
    expect(args.orderBy).toEqual([{ status: 'desc' }, { start_date: 'asc' }, { id: 'asc' }]);
    expect(args.where.AND[0]).toEqual(ownerWhere);
    expect(args.where.AND[1]).toEqual({ status: { in: ['IN_PROGRESS', 'PLANNING'] } });
    expect(args.where.AND[2].OR).toHaveLength(2);
    expect(args.where.AND[2].OR[1]).toEqual({ status: 'PLANNING' });
  });

  it('SHOULD page CURRENT after a PLANNING trip within PLANNING only, AND start at the top without cursor', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([]);
    await datasource.list({
      cursor: { date: '2027-04-12', id: 'x', rank: 1 },
      group: TripGroup.CURRENT,
      includeCancelled: false,
      limit: 30,
      owners,
    });
    await datasource.list({
      group: TripGroup.CURRENT,
      includeCancelled: false,
      limit: 30,
      owners,
    });

    expect(spies.tripFindMany.mock.calls[0][0].where.AND[2].OR).toHaveLength(1);
    expect(spies.tripFindMany.mock.calls[1][0].where.AND).toHaveLength(2);
  });

  it('SHOULD list PAST by newest start, with CANCELLED only when asked', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([]);
    await datasource.list({
      cursor: { date: '2027-04-12', id: 'x', rank: 0 },
      group: TripGroup.PAST,
      includeCancelled: true,
      limit: 30,
      owners,
    });
    await datasource.list({ group: TripGroup.PAST, includeCancelled: false, limit: 30, owners });

    const [withCancelled, without] = spies.tripFindMany.mock.calls.map((call) => call[0]);

    expect(withCancelled.orderBy).toEqual([{ start_date: 'desc' }, { id: 'asc' }]);
    expect(withCancelled.where.AND[1]).toEqual({ status: { in: ['DONE', 'CANCELLED'] } });
    expect(withCancelled.where.AND[2].OR[0]).toEqual({
      start_date: { lt: new Date('2027-04-12T00:00:00.000Z') },
    });
    expect(without.where.AND[1]).toEqual({ status: { in: ['DONE'] } });
    expect(without.where.AND).toHaveLength(2);
  });

  it('SHOULD count by status in one grouped query', async () => {
    const datasource = await setup();

    spies.tripGroupBy.mockResolvedValue([{ _count: { _all: 4 }, status: 'DONE' }]);

    await expect(datasource.count(owners)).resolves.toEqual([{ count: 4, status: 'DONE' }]);
    expect(spies.tripGroupBy).toHaveBeenCalledWith({
      _count: { _all: true },
      by: ['status'],
      where: ownerWhere,
    });
  });

  it('SHOULD read, delete AND purge trips', async () => {
    const datasource = await setup();

    spies.tripFindUnique.mockResolvedValue({ id: 't-1' });
    spies.tripDeleteMany.mockResolvedValue({ count: 3 });
    spies.queryRaw.mockResolvedValue([
      { storage_key: 'k1', thumb_key: 'k1.thumb.webp' },
      { storage_key: 'k2', thumb_key: null },
    ]);

    await expect(datasource.findById('t-1')).resolves.toEqual({ id: 't-1' });
    await expect(datasource.deleteById('t-1')).resolves.toEqual(['k1', 'k1.thumb.webp', 'k2']);
    await expect(datasource.deleteByOwner(OwnerType.FAMILY, 'fam-1')).resolves.toBe(3);
    expect(spies.tripDelete).toHaveBeenCalledWith({ where: { id: 't-1' } });
    expect(spies.tripDeleteMany).toHaveBeenCalledWith({
      where: { owner: 'FAMILY', owner_id: 'fam-1' },
    });
  });

  it('SHOULD return the guest names found by prefix', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ name: 'Marta' }, { name: 'Marcos' }]);

    await expect(datasource.findGuestNames(OwnerType.USER, 'user-1', 'Mar', 10)).resolves.toEqual([
      'Marta',
      'Marcos',
    ]);
  });

  it('SHOULD convert the member rows to guests with the user name, numbering a taken name', async () => {
    const datasource = await setup();

    spies.travelerFindMany
      .mockResolvedValueOnce([
        { id: 'r1', trip_id: 't-1', user: { name: 'Ana' } },
        { id: 'r2', trip_id: 't-2', user: { name: 'Ana' } },
        { id: 'r3', trip_id: 't-3', user: null },
      ])
      .mockResolvedValueOnce([{ name: 'ANA', trip_id: 't-1' }]);

    await expect(datasource.convertMembersToGuests('user-1', 'fam-1')).resolves.toBe(3);
    expect(spies.travelerUpdate).toHaveBeenNthCalledWith(1, {
      data: { former_member: true, kind: 'GUEST', name: 'Ana (2)', user_id: null },
      where: { id: 'r1' },
    });
    expect(spies.travelerUpdate).toHaveBeenNthCalledWith(2, {
      data: { former_member: true, kind: 'GUEST', name: 'Ana', user_id: null },
      where: { id: 'r2' },
    });
    expect(spies.travelerUpdate).toHaveBeenNthCalledWith(3, {
      data: { former_member: true, kind: 'GUEST', name: 'Guest', user_id: null },
      where: { id: 'r3' },
    });
  });

  it('SHOULD convert nothing when the user has no rows in the family trips', async () => {
    const datasource = await setup();

    spies.travelerFindMany.mockResolvedValue([]);

    await expect(datasource.convertMembersToGuests('user-1', 'fam-1')).resolves.toBe(0);
    expect(spies.travelerUpdate).not.toHaveBeenCalled();
    // Spec 153: the member's calendar links to the family's trips go in the same transaction.
    expect(spies.calendarFeedDeleteMany).toHaveBeenCalledWith({
      where: { trip: { owner: 'FAMILY', owner_id: 'fam-1' }, user_id: 'user-1' },
    });
  });

  it('SHOULD read the trips of a comparison with ONE query AND page the candidates (spec 148)', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([{ id: 't1' }]);

    await expect(datasource.findByIds(['t1', 't2'])).resolves.toEqual([{ id: 't1' }]);
    expect(spies.tripFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['t1', 't2'] } } }),
    );

    await datasource.listCandidates({ limit: 30, owners });

    expect(spies.tripFindMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [{ start_date: 'desc' }, { id: 'asc' }],
        take: 31,
        where: { AND: [ownerWhere, { status: { not: 'IDEA' } }] },
      }),
    );

    await datasource.listCandidates({
      cursor: { date: '2027-04-01', id: 't0' },
      limit: 30,
      owners,
    });

    expect(spies.tripFindMany.mock.calls[2][0].where.AND).toHaveLength(3);
  });

  it('SHOULD read the lookups of the ids with ONE query AND none for no ids (spec 144)', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([{ id: 't1' }]);

    await expect(datasource.findLookups([])).resolves.toEqual([]);
    expect(spies.tripFindMany).not.toHaveBeenCalled();
    await expect(datasource.findLookups(['t1'])).resolves.toEqual([{ id: 't1' }]);
    expect(spies.tripFindMany).toHaveBeenCalledWith({
      select: { color: true, icon: true, id: true, name: true, owner: true, owner_id: true },
      where: { id: { in: ['t1'] }, status: { not: 'IDEA' } },
    });
  });

  it('SHOULD read the active travel mode trips in ONE query, latest start first (spec 145 FR 4)', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([{ id: 't1' }]);

    await expect(datasource.findActiveTravelModeTrips('user-1')).resolves.toEqual([{ id: 't1' }]);
    expect(spies.tripFindMany).toHaveBeenCalledTimes(1);
    expect(spies.tripFindMany).toHaveBeenCalledWith({
      include: expect.anything(),
      orderBy: [{ start_date: 'desc' }, { id: 'asc' }],
      where: {
        status: 'IN_PROGRESS',
        travelers: { some: { kind: 'MEMBER', travel_mode_off: false, user_id: 'user-1' } },
      },
    });
  });

  it('SHOULD read the home candidates with the status windows and write the dismissal (spec 154)', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([{ id: 't1' }]);

    await expect(
      datasource.findHomeCandidates(
        'user-1',
        [{ owner: OwnerType.USER, ownerId: 'user-1' }],
        '2027-04-22',
      ),
    ).resolves.toEqual([{ id: 't1' }]);

    const member = { former_member: false, kind: 'MEMBER', user_id: 'user-1' };

    expect(spies.tripFindMany).toHaveBeenCalledWith({
      select: expect.anything(),
      where: {
        AND: [
          { OR: [{ owner: 'USER', owner_id: 'user-1' }] },
          { travelers: { some: member } },
          {
            OR: [
              { start_date: { lte: new Date('2027-04-22T00:00:00.000Z') }, status: 'IN_PROGRESS' },
              { end_date: { gte: new Date('2027-04-15T00:00:00.000Z') }, status: 'DONE' },
              { end_date: { gte: new Date('2027-04-22T00:00:00.000Z') }, status: 'PLANNING' },
            ],
          },
        ],
      },
    });

    const at = new Date('2027-04-22T10:00:00Z');

    await datasource.setHomeDismissed('t1', 'user-1', at);

    expect(spies.travelerUpdateMany).toHaveBeenCalledWith({
      data: { home_dismissed_at: at },
      where: { kind: 'MEMBER', trip_id: 't1', user_id: 'user-1' },
    });
  });

  it('SHOULD flip the flag of the member row of the user only (spec 145 FR 2)', async () => {
    const datasource = await setup();

    await datasource.setTravelModeOff('t1', 'user-1', true);

    expect(spies.travelerUpdateMany).toHaveBeenCalledWith({
      data: { travel_mode_off: true },
      where: { kind: 'MEMBER', trip_id: 't1', user_id: 'user-1' },
    });
  });

  it('SHOULD shift the itinerary rows in two passes through a far offset (spec 150 FR 22)', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
    spies.travelerFindMany.mockResolvedValue([]);
    spies.destinationFindMany.mockResolvedValue([]);

    await datasource.update('t-1', { ...write, shiftItineraryDays: 2 }, false);

    // The first statement keeps the savings goal deadline before the departure (spec 161 FR 5).
    expect(spies.executeRaw).toHaveBeenCalledTimes(5);
    expect(spies.executeRaw.mock.calls[1][0].values).toEqual([100_002, 't-1']);
    expect(spies.executeRaw.mock.calls[3][0].values).toEqual([-100_000, 't-1']);

    spies.executeRaw.mockClear();
    await datasource.update('t-1', write, false);

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
    expect(spies.executeRaw.mock.calls[0][0].sql).toContain('trip_savings_goals');
  });
});

describe('savings goal on a trip edit (spec 161)', () => {
  const move = {
    color: '#4F5BD5',
    currency: null,
    destinations: [],
    endDate: '2027-04-26',
    icon: 'airplane',
    name: 'Trip',
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    startDate: '2027-04-12',
    status: TripStatus.PLANNING,
    travelers: [],
  } as unknown as TripWrite;

  it('SHOULD move the deadline to the day before the new departure when it is after it', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'FAMILY' });
    spies.travelerFindMany.mockResolvedValue([]);
    spies.destinationFindMany.mockResolvedValue([]);

    await datasource.update('t-1', move, false);

    const query = spies.executeRaw.mock.calls[0][0];

    expect(query.sql).toContain('"deadline" > ');
    expect(query.values).toEqual(['2027-04-12', 't-1', '2027-04-12']);
  });

  it('SHOULD drop the sources that are not the family AND unlink a personal series on the move', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
    spies.travelerFindMany.mockResolvedValue([]);
    spies.destinationFindMany.mockResolvedValue([]);
    spies.placeFindMany.mockResolvedValue([]);
    spies.savingsGoalFindUnique.mockResolvedValue({
      id: 'g-1',
      recurrence: { owner: 'USER', owner_id: 'user-1', to_account_id: 'acc-1' },
    });
    spies.savingsSourceCount.mockResolvedValue(1);

    await datasource.update('t-1', move, false);

    expect(spies.savingsSourceDeleteMany).toHaveBeenCalledWith({
      where: {
        goal_id: 'g-1',
        NOT: {
          OR: [
            { account: { owner: 'FAMILY', owner_id: 'fam-1' } },
            { asset: { owner: 'FAMILY', owner_id: 'fam-1' } },
          ],
        },
      },
    });
    expect(spies.savingsGoalUpdate).toHaveBeenCalledWith({
      data: { transfer_recurrence_id: null },
      where: { id: 'g-1' },
    });
  });

  it('SHOULD keep a family series whose destination is still a source AND ignore a trip without goal', async () => {
    const datasource = await setup();

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
    spies.travelerFindMany.mockResolvedValue([]);
    spies.destinationFindMany.mockResolvedValue([]);
    spies.placeFindMany.mockResolvedValue([]);
    spies.savingsGoalFindUnique.mockResolvedValue({
      id: 'g-1',
      recurrence: { owner: 'FAMILY', owner_id: 'fam-1', to_account_id: 'acc-1' },
    });
    spies.savingsSourceCount.mockResolvedValue(1);

    await datasource.update('t-1', move, false);

    expect(spies.savingsGoalUpdate).not.toHaveBeenCalled();

    spies.savingsGoalFindUnique.mockResolvedValue(null);
    spies.savingsSourceDeleteMany.mockClear();
    await datasource.update('t-1', move, false);

    expect(spies.savingsSourceDeleteMany).not.toHaveBeenCalled();
  });
});

describe('idea writes, list, lookups AND helpers (spec 164)', () => {
  const idea: TripWrite = {
    ...write,
    currency: null,
    durationDays: 15,
    endDate: null,
    estimateAmount: 900_000,
    estimateMode: 'PER_PERSON' as never,
    notes: 'Cherry blossom',
    startDate: null,
    status: TripStatus.IDEA,
    whenMonth: 4,
    whenYear: 2028,
  };

  it('SHOULD write the idea columns AND null dates on create and update', async () => {
    const datasource = await setup();

    spies.tripCreate.mockResolvedValue({ id: 't-1' });
    await datasource.create(idea, 'user-1');

    expect(spies.tripCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          duration_days: 15,
          end_date: null,
          estimate_amount: BigInt(900_000),
          estimate_mode: 'PER_PERSON',
          notes: 'Cherry blossom',
          start_date: null,
          when_month: 4,
          when_year: 2028,
        }),
      }),
    );

    spies.tripFindUniqueOrThrow.mockResolvedValue({ id: 't-1', owner: 'USER' });
    spies.destinationFindMany.mockResolvedValue([]);
    await datasource.update('t-1', idea, false);

    expect(spies.tripUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          duration_days: 15,
          end_date: null,
          estimate_amount: BigInt(900_000),
          estimate_mode: 'PER_PERSON',
          notes: 'Cherry blossom',
          start_date: null,
          when_month: 4,
          when_year: 2028,
        }),
      }),
    );
    // An idea has no dates, so the savings goal deadline statement is skipped.
    expect(spies.executeRaw).not.toHaveBeenCalled();
  });

  it('SHOULD list IDEAS ordered by when (nulls last), created_at desc, id AND apply the keyset cursor', async () => {
    const datasource = await setup();
    const cursor = '202804:2026-12-01T10:00:00.000Z|idea-1';

    spies.tripFindMany.mockResolvedValue([]);
    await datasource.list({
      cursor: { createdAt: '2026-12-01T10:00:00.000Z', id: 'idea-1', whenSort: 202804 },
      group: TripGroup.IDEAS,
      includeCancelled: false,
      limit: 30,
      owners,
    });

    expect(spies.tripFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { when_sort: { nulls: 'last', sort: 'asc' } },
          { created_at: 'desc' },
          { id: 'asc' },
        ],
        where: {
          AND: [
            ownerWhere,
            { status: 'IDEA' },
            {
              OR: [
                { when_sort: { gt: 202804 } },
                { created_at: { lt: new Date('2026-12-01T10:00:00.000Z') }, when_sort: 202804 },
                {
                  created_at: new Date('2026-12-01T10:00:00.000Z'),
                  id: { gt: 'idea-1' },
                  when_sort: 202804,
                },
                { when_sort: null },
              ],
            },
          ],
        },
      }),
    );

    spies.tripFindMany.mockClear();
    await datasource.list({
      cursor: { createdAt: '2026-12-01T10:00:00.000Z', id: 'idea-1', whenSort: null },
      group: TripGroup.IDEAS,
      includeCancelled: false,
      limit: 30,
      owners,
    });

    expect(spies.tripFindMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            ownerWhere,
            { status: 'IDEA' },
            {
              OR: [
                { created_at: { lt: new Date('2026-12-01T10:00:00.000Z') } },
                { created_at: new Date('2026-12-01T10:00:00.000Z'), id: { gt: 'idea-1' } },
              ],
              when_sort: null,
            },
          ],
        },
      }),
    );
    expect(cursor).toContain('202804');
  });

  it('SHOULD filter out ideas on findLookups', async () => {
    const datasource = await setup();

    spies.tripFindMany.mockResolvedValue([]);
    await datasource.findLookups(['t1']);

    expect(spies.tripFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['t1'] }, status: { not: 'IDEA' } } }),
    );
  });

  it('SHOULD count places in one grouped read', async () => {
    const datasource = await setup();

    spies.placeGroupBy.mockResolvedValue([
      { _count: { _all: 3 }, trip_id: 't1' },
      { _count: { _all: 1 }, trip_id: 't2' },
    ]);

    await expect(datasource.countPlaces(['t1', 't2'])).resolves.toEqual([
      { count: 3, trip_id: 't1' },
      { count: 1, trip_id: 't2' },
    ]);
    expect(spies.placeGroupBy).toHaveBeenCalledWith({
      _count: { _all: true },
      by: ['trip_id'],
      where: { trip_id: { in: ['t1', 't2'] } },
    });
    spies.placeGroupBy.mockClear();
    await expect(datasource.countPlaces([])).resolves.toEqual([]);
    expect(spies.placeGroupBy).not.toHaveBeenCalled();
  });

  it('SHOULD count every travel blocker table for one trip (FR 18)', async () => {
    const datasource = await setup();

    spies.bookingCount.mockResolvedValue(1);
    spies.itineraryItemCount.mockResolvedValue(2);
    spies.itineraryDayCount.mockResolvedValue(1);
    spies.checklistCount.mockResolvedValue(3);
    spies.packingCount.mockResolvedValue(4);
    spies.budgetCount.mockResolvedValue(1);
    spies.savingsGoalCount.mockResolvedValue(1);
    spies.walletCount.mockResolvedValue(2);
    spies.currencyPlanCount.mockResolvedValue(1);
    spies.splitSettingsCount.mockResolvedValue(1);
    spies.guestExpenseCount.mockResolvedValue(2);
    spies.shareCount.mockResolvedValue(3);
    spies.settlementCount.mockResolvedValue(1);

    await expect(datasource.countIdeaBlockers('t1')).resolves.toEqual({
      BOOKINGS: 1,
      BUDGET: 1,
      CHECKLIST: 3,
      CURRENCY_PLAN: 1,
      ITINERARY: 3,
      PACKING: 4,
      SAVINGS_GOAL: 1,
      SETTLEMENTS: 1,
      SPLIT: 6,
      WALLETS: 2,
    });
    expect(spies.bookingCount).toHaveBeenCalledWith({ where: { trip_id: 't1' } });
    expect(spies.shareCount).toHaveBeenCalledWith({ where: { trip_id: 't1' } });
  });
});
