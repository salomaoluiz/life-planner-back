import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { SetDestinationCityUseCase } from './index';

const trips = { findById: jest.fn() };
const weather = { findGeocodes: jest.fn(), saveGeocode: jest.fn(), setDestinationGeo: jest.fn() };
const provider = { searchCities: jest.fn() };
const setup = new SetDestinationCityUseCase(trips as never, weather as never, provider as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const now = new Date('2027-02-01T12:00:00Z');
function city(id: number, countryCode = 'CL') {
  return {
    admin1: 'Coquimbo',
    country: 'Chile',
    countryCode,
    elevation: 40,
    latitude: -30,
    longitude: -71,
    name: 'Santiago',
    population: 1,
    sourceId: id,
    timezone: 'America/Santiago',
  };
}
async function run(overrides = {}) {
  return setup.execute({
    accessibleOwners: owners,
    destinationId: 'dest-1',
    id: 'trip-1',
    language: 'en',
    now,
    sourceId: 2,
    ...overrides,
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(
    tripFixture({
      destinations: [
        {
          countryCode: 'CL',
          geo: null,
          geoStatus: 'AMBIGUOUS' as never,
          id: 'dest-1',
          name: 'Santiago',
        },
      ],
    }),
  );
  weather.findGeocodes.mockResolvedValue([]);
  provider.searchCities.mockResolvedValue([city(1), city(2)]);
});

describe('SetDestinationCityUseCase', () => {
  it('SHOULD store the chosen city as MANUAL AND never change the destination name', async () => {
    const result = await run();

    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'dest-1',
      { city: city(2), label: 'Santiago, Coquimbo, Chile', status: 'MANUAL' },
      now,
    );
    expect(result).toMatchObject({
      geo: { label: 'Santiago, Coquimbo, Chile', sourceId: 2 },
      geoStatus: 'MANUAL',
      id: 'dest-1',
      name: 'Santiago',
    });
  });

  it('SHOULD look the candidates up with the search text WHEN q is sent', async () => {
    await run({ q: 'Santiago de Chile' });

    expect(provider.searchCities).toHaveBeenCalledWith('Santiago de Chile', 'CL', 5, 'en');
  });

  it('SHOULD answer 422 WEATHER_CITY_INVALID for an id that is not a candidate', async () => {
    await expect(run({ sourceId: 999 })).rejects.toMatchObject({
      response: { code: 'WEATHER_CITY_INVALID' },
    });
    expect(weather.setDestinationGeo).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 WEATHER_CITY_INVALID for a city of another country', async () => {
    provider.searchCities.mockResolvedValue([city(2, 'AR')]);

    await expect(run()).rejects.toMatchObject({ response: { code: 'WEATHER_CITY_INVALID' } });
  });

  it('SHOULD refuse a write on an archived family', async () => {
    trips.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));

    await expect(
      run({ accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }] }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD answer 404 for an unknown destination AND 503 WHEN the provider is down', async () => {
    await expect(run({ destinationId: 'nope' })).rejects.toBeInstanceOf(NotFoundException);

    provider.searchCities.mockRejectedValue(new Error('down'));

    await expect(run()).rejects.toMatchObject({
      response: { code: 'WEATHER_UNAVAILABLE', statusCode: 422 },
    });
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(run()).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(provider.searchCities).not.toHaveBeenCalled();
  });
});
