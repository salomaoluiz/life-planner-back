import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import {
  TripDestinationGeoStatus,
  TripStatus,
  WeatherCityMode,
  WeatherDayKind,
} from '@travel/domain/enum';
import { WeatherUnavailableError } from '@travel/domain/port/IWeatherProvider';

import { GetTripWeatherUseCase } from './index';

const trips = { findById: jest.fn() };
const itinerary = { listDays: jest.fn() };
const weather = {
  findDestinations: jest.fn(),
  findForecasts: jest.fn(),
  findGeocodes: jest.fn(),
  findNormals: jest.fn(),
  saveForecast: jest.fn(),
  saveGeocode: jest.fn(),
  saveNormals: jest.fn(),
  setDestinationGeo: jest.fn(),
};
const provider = { getDailyHistory: jest.fn(), getForecast: jest.fn(), searchCities: jest.fn() };
const setup = new GetTripWeatherUseCase(
  trips as never,
  itinerary as never,
  weather as never,
  provider as never,
);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const now = new Date('2027-02-01T12:00:00Z');
function dest(
  id: string,
  name: string,
  latitude: number,
  status = TripDestinationGeoStatus.RESOLVED,
) {
  return {
    countryCode: 'PT',
    geo:
      status === TripDestinationGeoStatus.PENDING
        ? null
        : geo(latitude, -9.14, `${name}, Portugal`),
    geoStatus: status,
    id,
    name,
  };
}
function forecastRow(key: string, fetchedAt: Date) {
  const days = Array.from({ length: 16 }, (_, index) => {
    const date = new Date(Date.UTC(2027, 1, 1 + index)).toISOString().slice(0, 10);

    return {
      apparentMax: 13,
      code: 63,
      date,
      max: 15.4,
      min: 10.2,
      precipitation: 4.2,
      rainChance: 80,
      sunrise: `${date}T07:31`,
      sunset: `${date}T18:12`,
      uvMax: 2,
      windMax: 28,
    };
  });
  const hourly = days.flatMap((day) =>
    Array.from({ length: 24 }, (_, hour) => ({
      rainChance: 40,
      temp: 12,
      time: `${day.date}T${String(hour).padStart(2, '0')}:00`,
    })),
  );

  return { daily: days, fetchedAt, hourly, locationKey: key, timezone: 'Europe/Lisbon' };
}
function geo(latitude: number, longitude: number, label: string) {
  return { elevation: 2, label, latitude, longitude, sourceId: 1, timezone: 'Europe/Lisbon' };
}
function hoursAgo(hours: number) {
  return new Date(now.getTime() - hours * 3_600_000);
}
function normalsRow(key: string) {
  const days = Array.from({ length: 366 }, (_, index) => ({
    condition: 'CLOUDY',
    key: new Date(Date.UTC(2024, 0, 1 + index)).toISOString().slice(5, 10),
    max: 14,
    maxRange: [11, 18],
    min: 7,
    precipitationMm: 2.8,
    rainChance: 45,
    sunrise: '07:38',
    sunset: '18:20',
    windMaxKmh: 22,
  }));

  return { days, fetchedAt: hoursAgo(1000), fromYear: 2017, locationKey: key, toYear: 2026 };
}
async function run(overrides = {}) {
  return setup.execute({
    accessibleOwners: owners,
    id: 'trip-1',
    language: 'pt',
    now,
    ...overrides,
  });
}
function trip(overrides = {}) {
  return tripFixture({
    destinations: [dest('lis', 'Lisboa', 38.72), dest('por', 'Porto', 41.15)],
    endDate: '2027-02-24',
    startDate: '2027-02-10',
    status: TripStatus.PLANNING,
    ...overrides,
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(trip());
  itinerary.listDays.mockResolvedValue([]);
  weather.findForecasts.mockResolvedValue([forecastRow('38.72,-9.14', hoursAgo(1))]);
  weather.findNormals.mockResolvedValue([normalsRow('38.72,-9.14')]);
});

describe('GetTripWeatherUseCase', () => {
  it('SHOULD label 10–16 Feb as FORECAST and 17–24 Feb as TYPICAL (today 1 Feb)', async () => {
    const result = await run();
    const kinds = Object.fromEntries(result.days.map((day) => [day.date, day.kind]));

    expect(result.days).toHaveLength(15);
    expect(kinds['2027-02-10']).toBe(WeatherDayKind.FORECAST);
    expect(kinds['2027-02-16']).toBe(WeatherDayKind.FORECAST);
    expect(kinds['2027-02-17']).toBe(WeatherDayKind.TYPICAL);
    expect(kinds['2027-02-24']).toBe(WeatherDayKind.TYPICAL);
    expect(result.cityMode).toBe(WeatherCityMode.DESTINATION);
    expect(result.stale).toBe(false);
    expect(result.unavailable).toBe(false);
  });

  it('SHOULD return a forecast day with rounded values, the periods AND the forecast start of a typical day', async () => {
    const result = await run();
    const first = result.days[0];
    const typical = result.days.find((day) => day.date === '2027-02-21');

    expect(first).toMatchObject({
      condition: 'RAIN',
      destinationId: 'lis',
      max: 15,
      min: 10,
      rainChance: 80,
      sunrise: '07:31',
    });
    expect(first.kind === WeatherDayKind.FORECAST && first.periods).toHaveLength(3);
    expect(typical).toMatchObject({
      forecastFrom: '2027-02-06',
      maxRange: [11, 18],
      years: [2017, 2026],
    });
  });

  it('SHOULD use the itinerary city of each day AND offer the ITINERARY mode', async () => {
    itinerary.listDays.mockResolvedValue([
      { date: '2027-02-10', destinationId: 'lis' },
      { date: '2027-02-11', destinationId: 'por' },
    ]);
    weather.findForecasts.mockResolvedValue([
      forecastRow('38.72,-9.14', hoursAgo(1)),
      forecastRow('41.15,-9.14', hoursAgo(1)),
    ]);

    const result = await run();

    expect(result.cityMode).toBe(WeatherCityMode.ITINERARY);
    expect(result.days.find((day) => day.date === '2027-02-11')?.destinationId).toBe('por');
    expect(result.days.find((day) => day.date === '2027-02-12')?.destinationId).toBe('lis');
  });

  it('SHOULD show every day in the selected destination', async () => {
    const result = await run({ destinationId: 'por' });

    expect(new Set(result.days.map((day) => day.destinationId))).toEqual(new Set(['por']));
  });

  it('SHOULD refuse WEATHER_DESTINATION_INVALID for a foreign or location-less destination', async () => {
    await expect(run({ destinationId: 'nope' })).rejects.toMatchObject({
      response: { code: 'WEATHER_DESTINATION_INVALID' },
    });

    trips.findById.mockResolvedValue(
      trip({
        destinations: [
          dest('lis', 'Lisboa', 38.72),
          { ...dest('x', 'X', 1, TripDestinationGeoStatus.NOT_FOUND), geo: null },
        ],
      }),
    );

    await expect(run({ destinationId: 'x' })).rejects.toMatchObject({
      response: { code: 'WEATHER_DESTINATION_INVALID' },
    });
  });

  it('SHOULD give NONE/NO_CITY for a destination that was not found AND keep the other days', async () => {
    trips.findById.mockResolvedValue(
      trip({
        destinations: [
          { ...dest('vb', 'Vila do Bispo', 0, TripDestinationGeoStatus.NOT_FOUND), geo: null },
        ],
      }),
    );
    provider.searchCities.mockResolvedValue([]);

    const result = await run();

    expect(result.days.every((day) => day.kind === WeatherDayKind.NONE)).toBe(true);
    expect(result.days[0]).toMatchObject({ reason: 'NO_CITY' });
    expect(result.unavailable).toBe(false);
  });

  it('SHOULD say the lookup failed WITH the reason WHEN a PENDING destination cannot be resolved (no "choose the city")', async () => {
    trips.findById.mockResolvedValue(
      trip({ destinations: [dest('lis', 'Lisboa', 0, TripDestinationGeoStatus.PENDING)] }),
    );
    weather.findDestinations.mockResolvedValue([
      { countryCode: 'PT', id: 'lis', name: 'Lisboa', tripId: 'trip-1' },
    ]);
    weather.findGeocodes.mockResolvedValue([]);
    provider.searchCities.mockRejectedValue(new WeatherUnavailableError('CIRCUIT_OPEN'));

    const result = await run();

    expect(result.error).toBe('CIRCUIT_OPEN');
    expect(result.unavailable).toBe(true);
    expect(result.days[0]).toMatchObject({ kind: WeatherDayKind.NONE, reason: 'UNAVAILABLE' });
  });

  it('SHOULD report the reason of a failed forecast fetch AND keep serving the stored data', async () => {
    weather.findForecasts.mockResolvedValue([forecastRow('38.72,-9.14', hoursAgo(7))]);
    provider.getForecast.mockRejectedValue(new WeatherUnavailableError('DAILY_LIMIT'));

    const result = await run();

    expect(result.error).toBe('DAILY_LIMIT');
    expect(result.stale).toBe(true);
    expect(result.days[0].kind).toBe(WeatherDayKind.FORECAST);
  });

  it('SHOULD report FAILED for an error that is not a provider refusal', async () => {
    weather.findForecasts.mockResolvedValue([]);
    weather.findNormals.mockResolvedValue([]);
    provider.getForecast.mockRejectedValue(new Error('down'));
    provider.getDailyHistory.mockRejectedValue(new Error('down'));

    expect((await run()).error).toBe('FAILED');
  });

  it('SHOULD not report an error WHEN everything worked', async () => {
    expect((await run()).error).toBeUndefined();
  });

  it('SHOULD resolve a PENDING destination on the read AND reload the trip', async () => {
    trips.findById
      .mockResolvedValueOnce(
        trip({ destinations: [dest('lis', 'Lisboa', 0, TripDestinationGeoStatus.PENDING)] }),
      )
      .mockResolvedValueOnce(trip({ destinations: [dest('lis', 'Lisboa', 38.72)] }));
    weather.findDestinations.mockResolvedValue([
      { countryCode: 'PT', id: 'lis', name: 'Lisboa', tripId: 'trip-1' },
    ]);
    weather.findGeocodes.mockResolvedValue([]);
    provider.searchCities.mockResolvedValue([
      {
        admin1: 'Lisboa',
        country: 'Portugal',
        countryCode: 'PT',
        elevation: 2,
        latitude: 38.72,
        longitude: -9.14,
        name: 'Lisboa',
        population: 1,
        sourceId: 1,
        timezone: 'Europe/Lisbon',
      },
    ]);

    const result = await run();

    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'lis',
      expect.objectContaining({ status: 'RESOLVED' }),
      now,
    );
    expect(result.days[0].kind).toBe(WeatherDayKind.FORECAST);
  });

  it('SHOULD serve a 7 h old forecast as stale WHEN the provider fails', async () => {
    weather.findForecasts.mockResolvedValue([forecastRow('38.72,-9.14', hoursAgo(7))]);
    provider.getForecast.mockRejectedValue(new Error('down'));

    const result = await run();

    expect(result.stale).toBe(true);
    expect(result.fetchedAt).toEqual(hoursAgo(7));
    expect(result.days[0].kind).toBe(WeatherDayKind.FORECAST);
  });

  it('SHOULD fall back to TYPICAL WHEN the stored forecast is older than 48 h', async () => {
    weather.findForecasts.mockResolvedValue([forecastRow('38.72,-9.14', hoursAgo(50))]);
    provider.getForecast.mockRejectedValue(new Error('down'));

    const result = await run();

    expect(result.days[0].kind).toBe(WeatherDayKind.TYPICAL);
  });

  it('SHOULD say unavailable WHEN nothing is stored AND the provider fails', async () => {
    weather.findForecasts.mockResolvedValue([]);
    weather.findNormals.mockResolvedValue([]);
    provider.getForecast.mockRejectedValue(new Error('down'));
    provider.getDailyHistory.mockRejectedValue(new Error('down'));

    const result = await run();

    expect(result.unavailable).toBe(true);
    expect(result.days.every((day) => day.kind === WeatherDayKind.NONE)).toBe(true);
    expect(result.days[0]).toMatchObject({ reason: 'UNAVAILABLE' });
  });

  it('SHOULD say unavailable instead of failing WHEN the weather tables cannot be read', async () => {
    weather.findForecasts.mockRejectedValue(new Error('db'));

    const result = await run();

    expect(result.unavailable).toBe(true);
  });

  it('SHOULD skip the days before today of the destination AND start at today', async () => {
    const result = await run({ now: new Date('2027-02-20T12:00:00Z') });

    expect(result.days[0].date).toBe('2027-02-20');
    expect(result.days).toHaveLength(5);
  });

  it.each([
    ['DONE', { status: TripStatus.DONE }],
    ['CANCELLED', { status: TripStatus.CANCELLED }],
    ['ended', { endDate: '2027-01-20', startDate: '2027-01-10' }],
  ])('SHOULD return no days for a %s trip', async (_label, overrides) => {
    trips.findById.mockResolvedValue(trip(overrides));

    const result = await run();

    expect(result.days).toEqual([]);
    expect(result.destinations).toHaveLength(2);
  });

  it('SHOULD cut a long trip at 90 days AND flag it', async () => {
    trips.findById.mockResolvedValue(trip({ endDate: '2027-08-01', startDate: '2027-03-01' }));

    const result = await run();

    expect(result.days).toHaveLength(90);
    expect(result.truncated).toBe(true);
  });

  it('SHOULD answer 404 WHEN the trip is not readable', async () => {
    trips.findById.mockResolvedValue(trip({ ownerId: 'other-user' }));

    await expect(run()).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD read the 29 February of a leap year from the 28 February normals', async () => {
    trips.findById.mockResolvedValue(
      trip({
        destinations: [dest('lis', 'Lisboa', 38.72)],
        endDate: '2028-02-29',
        startDate: '2028-02-29',
      }),
    );

    const result = await run({ now: new Date('2027-12-01T12:00:00Z') });

    expect(result.days[0]).toMatchObject({
      date: '2028-02-29',
      kind: WeatherDayKind.TYPICAL,
      max: 14,
    });
  });

  it('SHOULD summarize each city', async () => {
    const result = await run({ destinationId: 'lis' });

    expect(result.summaries).toEqual([
      expect.objectContaining({ days: 7, destinationId: 'lis', kind: WeatherDayKind.FORECAST }),
    ]);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      trip({ endDate: undefined, startDate: undefined, status: TripStatus.IDEA }),
    );

    await expect(run()).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(provider.getForecast).not.toHaveBeenCalled();
  });
});
