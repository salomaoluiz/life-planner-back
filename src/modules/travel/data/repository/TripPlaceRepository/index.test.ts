import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import { TripPlaceRepository } from './index';

const spies = {
  countByTrip: jest.fn(),
  create: jest.fn(),
  deleteById: jest.fn(),
  findById: jest.fn(),
  listByTrip: jest.fn(),
  listVisited: jest.fn(),
  update: jest.fn(),
};
const row = {
  address: null,
  category_id: 'c-1',
  cost_amount: BigInt(1500),
  cost_currency: 'EUR',
  destination_id: 'd-1',
  id: 'p-1',
  maps_url: null,
  name: 'Lello',
  notes: null,
  opening_hours: null,
  priority: 'MUST',
  rating: 5,
  recommend: true,
  trip_id: 't-1',
  visited_on: new Date('2027-04-20T00:00:00.000Z'),
};
const write = {
  address: null,
  categoryId: 'c-1',
  cost: { amount: 1500, currency: 'EUR' },
  destinationId: 'd-1',
  mapsUrl: null,
  name: 'Lello',
  notes: null,
  openingHours: null,
  priority: TripPlacePriority.MUST,
};

let setup: TripPlaceRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripPlaceRepository, { provide: 'ITripPlaceDatasource', useValue: spies }],
  }).compile();

  setup = module.get(TripPlaceRepository);
});

describe('TripPlaceRepository', () => {
  it('SHOULD map a row with cost and visit to an entity', async () => {
    spies.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    await expect(setup.findById('p-1')).resolves.toEqual({
      address: null,
      categoryId: 'c-1',
      cost: { amount: 1500, currency: 'EUR' },
      destinationId: 'd-1',
      id: 'p-1',
      mapsUrl: null,
      name: 'Lello',
      notes: null,
      openingHours: null,
      priority: 'MUST',
      tripId: 't-1',
      visit: { rating: 5, recommend: true, visitedOn: '2027-04-20' },
    });
    await expect(setup.findById('x')).resolves.toBeNull();
  });

  it('SHOULD map a row without cost or visit', async () => {
    spies.listByTrip.mockResolvedValue([
      { ...row, cost_amount: null, cost_currency: null, visited_on: null },
    ]);

    const [place] = await setup.listByTrip('t-1');

    expect(place.cost).toBeNull();
    expect(place.visit).toBeNull();
  });

  it('SHOULD write the columns of a create AND an update', async () => {
    spies.create.mockResolvedValue(row);
    spies.update.mockResolvedValue(row);

    await setup.create('t-1', write, 'u-1');
    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        category_id: 'c-1',
        cost_amount: BigInt(1500),
        cost_currency: 'EUR',
        created_by: 'u-1',
        trip_id: 't-1',
      }),
    );
    await setup.update('p-1', { ...write, cost: null });
    expect(spies.update).toHaveBeenCalledWith(
      'p-1',
      expect.objectContaining({ cost_amount: null, cost_currency: null }),
    );
  });

  it('SHOULD set AND clear the visit', async () => {
    spies.update.mockResolvedValue(row);

    await setup.setVisit('p-1', { rating: 4, recommend: null, visitedOn: '2027-04-14' });
    expect(spies.update).toHaveBeenLastCalledWith('p-1', {
      rating: 4,
      recommend: null,
      visited_on: new Date('2027-04-14T00:00:00.000Z'),
    });
    await setup.clearVisit('p-1');
    expect(spies.update).toHaveBeenLastCalledWith('p-1', {
      rating: null,
      recommend: null,
      visited_on: null,
    });
  });

  it('SHOULD map visited rows: destination, else the first destination country with no city', async () => {
    const trip = {
      destinations: [{ country_code: 'ES' }],
      name: 'Trip',
      owner: 'USER',
      owner_id: 'u-1',
    };

    spies.listVisited.mockResolvedValue([
      {
        ...row,
        category: { name_key: 'food' },
        destination: { country_code: 'PT', name: 'Porto' },
        trip,
      },
      { ...row, category: null, destination: null, trip },
    ]);

    const [withDestination, without] = await setup.listVisited([
      { owner: OwnerType.USER, ownerId: 'u-1' },
    ]);

    expect(withDestination).toMatchObject({
      categoryKey: 'food',
      countryCode: 'PT',
      destinationName: 'Porto',
      tripName: 'Trip',
      tripOwner: 'USER',
      tripOwnerId: 'u-1',
    });
    expect(without).toMatchObject({ categoryKey: null, countryCode: 'ES', destinationName: '' });
  });

  it('SHOULD count AND delete through the datasource', async () => {
    spies.countByTrip.mockResolvedValue(9);

    await expect(setup.countByTrip('t-1')).resolves.toBe(9);
    await setup.deleteById('p-1');
    expect(spies.deleteById).toHaveBeenCalledWith('p-1');
  });
});
