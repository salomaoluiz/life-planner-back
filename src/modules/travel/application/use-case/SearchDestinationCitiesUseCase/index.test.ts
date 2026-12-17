import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { SearchDestinationCitiesUseCase } from './index';

const trips = { findById: jest.fn() };
const weather = { findGeocodes: jest.fn(), findNormals: jest.fn(), saveGeocode: jest.fn() };
const provider = { searchCities: jest.fn() };
const setup = new SearchDestinationCitiesUseCase(
  trips as never,
  weather as never,
  provider as never,
);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const now = new Date('2027-02-01T12:00:00Z');
async function run(overrides = {}) {
  return setup.execute({
    accessibleOwners: owners,
    destinationId: 'dest-1',
    id: 'trip-1',
    language: 'en',
    now,
    ...overrides,
  });
}
function santiago(id: number, region: string) {
  return {
    admin1: region,
    country: 'Chile',
    countryCode: 'CL',
    elevation: 570,
    latitude: -33.45,
    longitude: -70.66 + id / 100,
    name: 'Santiago',
    population: 1,
    sourceId: id,
    timezone: 'America/Santiago',
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(
    tripFixture({
      destinations: [
        {
          countryCode: 'CL',
          geo: {
            elevation: 570,
            label: 'x',
            latitude: -33.45,
            longitude: -70.65,
            sourceId: 3117735,
            timezone: 'America/Santiago',
          },
          geoStatus: 'AMBIGUOUS' as never,
          id: 'dest-1',
          name: 'Santiago',
        },
      ],
      startDate: '2027-03-10',
    }),
  );
  weather.findGeocodes.mockResolvedValue([]);
  weather.findNormals.mockResolvedValue([]);
  provider.searchCities.mockResolvedValue([santiago(1, 'Metropolitana'), santiago(2, 'Coquimbo')]);
});

describe('SearchDestinationCitiesUseCase', () => {
  it('SHOULD list the candidates of the destination name in its country AND the selected one', async () => {
    const result = await run();

    expect(provider.searchCities).toHaveBeenCalledWith('Santiago', 'CL', 5, 'en');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      elevation: 570,
      name: 'Santiago',
      region: 'Metropolitana',
      sourceId: 1,
      timezone: 'America/Santiago',
    });
    expect(result.selectedSourceId).toBe(3117735);
  });

  it('SHOULD search by q instead of the destination name', async () => {
    await run({ q: ' Santiago de Chile ' });

    expect(provider.searchCities).toHaveBeenCalledWith('Santiago de Chile', 'CL', 5, 'en');
  });

  it('SHOULD add the typical min and max of the first trip month WHEN the normals are stored', async () => {
    const days = Array.from({ length: 31 }, (_, index) => ({
      key: `03-${String(index + 1).padStart(2, '0')}`,
      max: 29,
      min: 13,
    }));

    weather.findNormals.mockResolvedValue([{ days, locationKey: '-33.45,-70.65' }]);
    provider.searchCities.mockResolvedValue([
      { ...santiago(1, 'Metropolitana'), longitude: -70.65 },
    ]);

    const result = await run();

    expect(result.items[0].typical).toEqual({ max: 29, min: 13, month: '2027-03' });
    expect(weather.findNormals).toHaveBeenCalledTimes(1);
  });

  it('SHOULD omit the typical climate WHEN it is not stored', async () => {
    expect((await run()).items[0].typical).toBeUndefined();
  });

  it('SHOULD answer 503 WEATHER_UNAVAILABLE WHEN the provider is down AND nothing is cached', async () => {
    provider.searchCities.mockRejectedValue(new Error('down'));

    await expect(run()).rejects.toMatchObject({
      response: { code: 'WEATHER_UNAVAILABLE', statusCode: 422 },
    });
  });

  it('SHOULD answer 404 for a destination that is not in the trip', async () => {
    await expect(run({ destinationId: 'nope' })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(run()).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
