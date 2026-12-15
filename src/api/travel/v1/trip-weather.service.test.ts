import { TripWeatherService } from '@api/travel/v1/trip-weather.service';
import { TripDestinationGeoStatus, WeatherDayKind } from '@travel/domain/enum';

const getWeather = { execute: jest.fn() };
const search = { execute: jest.fn() };
const setCity = { execute: jest.fn() };
const families = { execute: jest.fn() };
const setup = new TripWeatherService(
  getWeather as never,
  search as never,
  setCity as never,
  families as never,
);
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];

beforeEach(() => {
  jest.resetAllMocks();
  families.execute.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);
});

describe('TripWeatherService', () => {
  it('SHOULD read the weather for the owners of the caller AND leave nulls out of the days', async () => {
    getWeather.execute.mockResolvedValue({
      cityMode: 'SINGLE',
      days: [
        {
          apparentMax: null,
          condition: 'RAIN',
          date: '2027-02-12',
          destinationId: 'lis',
          kind: WeatherDayKind.FORECAST,
          max: 15,
          min: 10,
          periods: [{ key: 'MORNING', rainChance: null, temp: 11 }],
          precipitationMm: 4.2,
          rainChance: 80,
          sunrise: null,
          sunset: '18:12',
          uvMax: null,
          windMaxKmh: 28,
        },
        { date: '2027-02-13', destinationId: null, kind: WeatherDayKind.NONE, reason: 'NO_CITY' },
      ],
      destinations: [
        {
          countryCode: 'PT',
          geoLabel: null,
          geoStatus: TripDestinationGeoStatus.PENDING,
          id: 'lis',
          name: 'Lisboa',
        },
      ],
      fetchedAt: new Date('2027-02-01T11:00:00Z'),
      stale: false,
      summaries: [],
      truncated: false,
      unavailable: false,
    });

    const result = await setup.get('user-1', 'trip-1', { destinationId: 'lis' }, 'pt');

    expect(getWeather.execute).toHaveBeenCalledWith({
      accessibleOwners: owners,
      destinationId: 'lis',
      id: 'trip-1',
      language: 'pt',
    });
    expect(result.fetchedAt).toBe('2027-02-01T11:00:00.000Z');
    expect(result.days[0]).toEqual({
      condition: 'RAIN',
      date: '2027-02-12',
      destinationId: 'lis',
      kind: 'FORECAST',
      max: 15,
      min: 10,
      periods: [{ key: 'MORNING', temp: 11 }],
      precipitationMm: 4.2,
      rainChance: 80,
      sunset: '18:12',
      windMaxKmh: 28,
    });
    expect(result.days[1]).toEqual({ date: '2027-02-13', kind: 'NONE', reason: 'NO_CITY' });
    expect(result.destinations[0]).not.toHaveProperty('geoLabel');
  });

  it('SHOULD pass the error reason of the read on', async () => {
    getWeather.execute.mockResolvedValue({
      cityMode: 'SINGLE',
      days: [],
      destinations: [],
      error: 'CIRCUIT_OPEN',
      fetchedAt: null,
      stale: false,
      summaries: [],
      truncated: false,
      unavailable: true,
    });

    expect((await setup.get('user-1', 'trip-1', {}, 'en')).error).toBe('CIRCUIT_OPEN');
  });

  it('SHOULD omit the fetch time WHEN no forecast was used', async () => {
    getWeather.execute.mockResolvedValue({
      cityMode: 'SINGLE',
      days: [],
      destinations: [],
      fetchedAt: null,
      stale: false,
      summaries: [],
      truncated: false,
      unavailable: true,
    });

    expect(await setup.get('user-1', 'trip-1', {}, 'en')).not.toHaveProperty('fetchedAt');
  });

  it('SHOULD search the candidates with the text AND the language', async () => {
    search.execute.mockResolvedValue({
      items: [
        { elevation: null, name: 'Santiago', region: 'Coquimbo', sourceId: 1, timezone: 'x' },
      ],
      selectedSourceId: null,
    });

    const result = await setup.cityCandidates(
      'user-1',
      'trip-1',
      'dest-1',
      { q: 'Santiago' },
      'en',
    );

    expect(search.execute).toHaveBeenCalledWith({
      accessibleOwners: owners,
      destinationId: 'dest-1',
      id: 'trip-1',
      language: 'en',
      q: 'Santiago',
    });
    expect(result).toEqual({
      items: [{ name: 'Santiago', region: 'Coquimbo', sourceId: 1, timezone: 'x' }],
    });
  });

  it('SHOULD set the city AND answer with the destination', async () => {
    setCity.execute.mockResolvedValue({
      countryCode: 'CL',
      geo: { label: 'Santiago, Coquimbo, Chile' },
      geoStatus: 'MANUAL',
      id: 'dest-1',
      name: 'Santiago',
    });

    const result = await setup.setCity(
      'user-1',
      'trip-1',
      'dest-1',
      { q: undefined, sourceId: 2 },
      'en',
    );

    expect(setCity.execute).toHaveBeenCalledWith(
      expect.objectContaining({ destinationId: 'dest-1', id: 'trip-1', sourceId: 2 }),
    );
    expect(result).toEqual({
      countryCode: 'CL',
      geoLabel: 'Santiago, Coquimbo, Chile',
      geoStatus: 'MANUAL',
      id: 'dest-1',
      name: 'Santiago',
    });
  });
});
