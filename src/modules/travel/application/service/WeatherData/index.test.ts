import { TripDestinationGeoStatus } from '@travel/domain/enum';

import { labelOf, loadWeatherData, resolveDestinations, resolveGeocode } from './index';

const weather = {
  findForecasts: jest.fn(),
  findGeocodes: jest.fn(),
  findNormals: jest.fn(),
  saveForecast: jest.fn(),
  saveGeocode: jest.fn(),
  saveNormals: jest.fn(),
  setDestinationGeo: jest.fn(),
};
const provider = { getDailyHistory: jest.fn(), getForecast: jest.fn(), searchCities: jest.fn() };
const deps = { provider, weather } as never;
const now = new Date('2027-02-01T12:00:00Z');
function city(id: number, name = 'Lisboa') {
  return {
    admin1: 'Lisboa',
    country: 'Portugal',
    countryCode: 'PT',
    elevation: 2,
    latitude: 38.71667,
    longitude: -9.13333,
    name,
    population: 1,
    sourceId: id,
    timezone: 'Europe/Lisbon',
  };
}
function hoursAgo(hours: number) {
  return new Date(now.getTime() - hours * 3_600_000);
}
const forecastPayload = { daily: [], hourly: [], timezone: 'Europe/Lisbon' };
const range = { from: 2016, to: 2025 };

beforeEach(() => {
  jest.resetAllMocks();
  weather.findForecasts.mockResolvedValue([]);
  weather.findGeocodes.mockResolvedValue([]);
  weather.findNormals.mockResolvedValue([]);
});

describe('labelOf', () => {
  it('SHOULD join name, region and country', () => {
    expect(labelOf(city(1))).toBe('Lisboa, Lisboa, Portugal');
    expect(labelOf({ ...city(1), admin1: null })).toBe('Lisboa, Portugal');
  });
});

describe('resolveGeocode', () => {
  it('SHOULD serve the cached results WITHOUT a call', async () => {
    weather.findGeocodes.mockResolvedValue([
      { fetchedAt: hoursAgo(9000), queryKey: 'k', results: [city(1)] },
    ]);

    expect(await resolveGeocode(deps, 'Lisboa', 'PT', 'en', now)).toEqual([city(1)]);
    expect(provider.searchCities).not.toHaveBeenCalled();
  });

  it('SHOULD call the provider AND cache the answer WHEN nothing is cached', async () => {
    provider.searchCities.mockResolvedValue([city(1)]);

    expect(await resolveGeocode(deps, ' Lisboa ', 'PT', 'pt', now)).toEqual([city(1)]);
    expect(provider.searchCities).toHaveBeenCalledWith('Lisboa', 'PT', 5, 'pt');
    expect(weather.saveGeocode).toHaveBeenCalledWith({
      fetchedAt: now,
      queryKey: 'lisboa|PT|pt',
      results: [city(1)],
    });
  });

  it('SHOULD retry a cached empty result only after 30 days', async () => {
    weather.findGeocodes.mockResolvedValue([
      { fetchedAt: hoursAgo(24 * 29), queryKey: 'k', results: [] },
    ]);

    expect(await resolveGeocode(deps, 'Nowhere', 'PT', 'en', now)).toEqual([]);
    expect(provider.searchCities).not.toHaveBeenCalled();

    weather.findGeocodes.mockResolvedValue([
      { fetchedAt: hoursAgo(24 * 31), queryKey: 'k', results: [] },
    ]);
    provider.searchCities.mockResolvedValue([city(2)]);

    expect(await resolveGeocode(deps, 'Nowhere', 'PT', 'en', now)).toEqual([city(2)]);
  });

  it('SHOULD return null WHEN the provider fails AND nothing is cached', async () => {
    provider.searchCities.mockRejectedValue(new Error('down'));

    expect(await resolveGeocode(deps, 'Lisboa', 'PT', 'en', now)).toBeNull();
  });
});

describe('resolveDestinations', () => {
  function destination(id: string, name: string) {
    return { countryCode: 'PT', id, name, tripId: 't1' };
  }

  it('SHOULD store RESOLVED, AMBIGUOUS (first result) AND NOT_FOUND', async () => {
    const answers: Record<string, ReturnType<typeof city>[]> = {
      Lisboa: [city(1)],
      Santiago: [city(2, 'Santiago'), city(3, 'Santiago')],
    };

    provider.searchCities.mockImplementation(async (name: string) => answers[name] ?? []);

    await resolveDestinations(
      deps,
      [
        destination('d1', 'Lisboa'),
        destination('d2', 'Santiago'),
        destination('d3', 'Vila do Bispo'),
      ],
      'en',
      now,
    );

    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'd1',
      {
        city: city(1),
        label: 'Lisboa, Lisboa, Portugal',
        status: TripDestinationGeoStatus.RESOLVED,
      },
      now,
    );
    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'd2',
      expect.objectContaining({
        city: city(2, 'Santiago'),
        status: TripDestinationGeoStatus.AMBIGUOUS,
      }),
      now,
    );
    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'd3',
      { city: null, label: null, status: TripDestinationGeoStatus.NOT_FOUND },
      now,
    );
  });

  it('SHOULD leave the destination PENDING WHEN the lookup fails', async () => {
    provider.searchCities.mockRejectedValue(new Error('down'));

    await resolveDestinations(deps, [destination('d1', 'Lisboa')], 'en', now);

    expect(weather.setDestinationGeo).not.toHaveBeenCalled();
  });

  it('SHOULD look a name up once for two destinations with the same name and country', async () => {
    provider.searchCities.mockResolvedValue([city(1)]);

    await resolveDestinations(
      deps,
      [destination('d1', 'Lisboa'), destination('d2', 'lisboa')],
      'en',
      now,
    );

    expect(provider.searchCities).toHaveBeenCalledTimes(1);
    expect(weather.setDestinationGeo).toHaveBeenCalledTimes(2);
  });
});

describe('loadWeatherData', () => {
  const place = { latitude: 38.72, longitude: -9.14 };
  function input(overrides = {}) {
    return {
      forecastPlaces: new Map([['38.72,-9.14', place]]),
      normalsPlaces: new Map<string, typeof place>(),
      now,
      range,
      ...overrides,
    };
  }

  it('SHOULD NOT call the provider for a 2 h old forecast', async () => {
    weather.findForecasts.mockResolvedValue([
      { daily: [], fetchedAt: hoursAgo(2), hourly: [], locationKey: '38.72,-9.14', timezone: 'x' },
    ]);

    const result = await loadWeatherData(deps, input());

    expect(provider.getForecast).not.toHaveBeenCalled();
    expect(result.forecasts.get('38.72,-9.14')?.fetchedAt).toEqual(hoursAgo(2));
  });

  it('SHOULD fetch AND replace a 4 h old forecast', async () => {
    weather.findForecasts.mockResolvedValue([
      { daily: [], fetchedAt: hoursAgo(4), hourly: [], locationKey: '38.72,-9.14', timezone: 'x' },
    ]);
    provider.getForecast.mockResolvedValue(forecastPayload);

    const result = await loadWeatherData(deps, input());

    expect(provider.getForecast).toHaveBeenCalledWith(38.72, -9.14);
    expect(weather.saveForecast).toHaveBeenCalledWith(
      expect.objectContaining({
        fetchedAt: now,
        locationKey: '38.72,-9.14',
        timezone: 'Europe/Lisbon',
      }),
    );
    expect(result.forecasts.get('38.72,-9.14')?.fetchedAt).toEqual(now);
  });

  it('SHOULD serve the stale forecast AND flag the failure WHEN the provider fails', async () => {
    weather.findForecasts.mockResolvedValue([
      { daily: [], fetchedAt: hoursAgo(7), hourly: [], locationKey: '38.72,-9.14', timezone: 'x' },
    ]);
    provider.getForecast.mockRejectedValue(new Error('down'));

    const result = await loadWeatherData(deps, input());

    expect(result.fetchFailed).toBe(true);
    expect(result.forecasts.get('38.72,-9.14')?.fetchedAt).toEqual(hoursAgo(7));
  });

  it('SHOULD fetch at most 3 locations per request', async () => {
    provider.getForecast.mockResolvedValue(forecastPayload);
    const places = new Map(
      ['1', '2', '3', '4', '5'].map((n) => [
        `${n}.00,${n}.00`,
        { latitude: Number(n), longitude: Number(n) },
      ]),
    );

    await loadWeatherData(deps, input({ forecastPlaces: places }));

    expect(provider.getForecast).toHaveBeenCalledTimes(3);
  });

  it('SHOULD build, save AND serve the climate normals WHEN they are missing', async () => {
    provider.getDailyHistory.mockResolvedValue([
      {
        code: 3,
        date: '2020-02-21',
        max: 14,
        min: 7,
        precipitation: 0,
        sunrise: null,
        sunset: null,
        windMax: 10,
      },
    ]);

    const result = await loadWeatherData(
      deps,
      input({ forecastPlaces: new Map(), normalsPlaces: new Map([['38.72,-9.14', place]]) }),
    );

    expect(provider.getDailyHistory).toHaveBeenCalledWith(38.72, -9.14, '2016-01-01', '2025-12-31');
    expect(weather.saveNormals).toHaveBeenCalledWith(
      expect.objectContaining({ fromYear: 2016, locationKey: '38.72,-9.14', toYear: 2025 }),
    );
    expect(result.normals.get('38.72,-9.14')?.days.length).toBeGreaterThan(0);
  });

  it('SHOULD NOT read anything WHEN no place is needed', async () => {
    const result = await loadWeatherData(deps, input({ forecastPlaces: new Map() }));

    expect(result.forecasts.size).toBe(0);
    expect(weather.findForecasts).not.toHaveBeenCalled();
  });
});
