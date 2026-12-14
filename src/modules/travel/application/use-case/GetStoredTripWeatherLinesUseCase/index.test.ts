import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripDestinationGeoStatus } from '@travel/domain/enum';

import { GetStoredTripWeatherLinesUseCase } from './index';

const weather = { findForecasts: jest.fn() };
const setup = new GetStoredTripWeatherLinesUseCase(weather as never);
const now = new Date('2027-02-01T12:00:00Z');
function hoursAgo(hours: number) {
  return new Date(now.getTime() - hours * 3_600_000);
}
function located(id: string, name: string, latitude: number) {
  return {
    countryCode: 'PT',
    geo: {
      elevation: 1,
      label: name,
      latitude,
      longitude: -9.14,
      sourceId: 1,
      timezone: 'Europe/Lisbon',
    },
    geoStatus: TripDestinationGeoStatus.RESOLVED,
    id,
    name,
  };
}
function row(key: string, fetchedAt: Date, rain = 10) {
  return {
    daily: Array.from({ length: 16 }, (_, index) => ({
      apparentMax: null,
      code: 3,
      date: new Date(Date.UTC(2027, 1, 1 + index)).toISOString().slice(0, 10),
      max: index === 9 ? 18.4 : 16,
      min: index === 9 ? 11.2 : 15,
      precipitation: 0,
      rainChance: index === 10 || index === 11 ? 70 : rain,
      sunrise: null,
      sunset: null,
      uvMax: null,
      windMax: null,
    })),
    fetchedAt,
    hourly: [],
    locationKey: key,
    timezone: 'Europe/Lisbon',
  };
}
function trip(destinations = [located('lis', 'Lisboa', 38.72)]) {
  return tripFixture({ destinations, endDate: '2027-02-12', startDate: '2027-02-10' });
}

beforeEach(() => jest.resetAllMocks());

describe('GetStoredTripWeatherLinesUseCase', () => {
  it('SHOULD summarize the stored forecast over the trip days of the window', async () => {
    weather.findForecasts.mockResolvedValue([row('38.72,-9.14', hoursAgo(3))]);

    const result = await setup.execute({ now, trips: [trip()] });

    expect(result.get('trip-1')?.line).toEqual({
      cities: 1,
      destinationId: 'lis',
      max: 18,
      min: 11,
      rainDays: 2,
    });
  });

  it('SHOULD read ALL the trips with ONE query', async () => {
    weather.findForecasts.mockResolvedValue([]);

    await setup.execute({
      now,
      trips: [trip(), { ...trip([located('por', 'Porto', 41.15)]), id: 'trip-2' }],
    });

    expect(weather.findForecasts).toHaveBeenCalledTimes(1);
    expect(weather.findForecasts).toHaveBeenCalledWith(['38.72,-9.14', '41.15,-9.14']);
  });

  it('SHOULD give nothing for a forecast older than 24 h, a trip without city or without a stored row', async () => {
    weather.findForecasts.mockResolvedValue([row('38.72,-9.14', hoursAgo(25))]);

    const result = await setup.execute({
      now,
      trips: [trip(), { ...trip([]), id: 'trip-2' }],
    });

    expect(result.get('trip-1')).toEqual({ line: null, startDay: null });
    expect(result.get('trip-2')).toEqual({ line: null, startDay: null });
  });

  it('SHOULD count the cities AND give the first day of the first city for the summary sentence', async () => {
    weather.findForecasts.mockResolvedValue([
      row('38.72,-9.14', hoursAgo(1)),
      row('41.15,-9.14', hoursAgo(1)),
    ]);

    const result = await setup.execute({
      now,
      trips: [trip([located('lis', 'Lisboa', 38.72), located('por', 'Porto', 41.15)])],
    });

    expect(result.get('trip-1')?.line?.cities).toBe(2);
    expect(result.get('trip-1')?.startDay).toEqual({
      city: 'Lisboa',
      date: '2027-02-10',
      max: 18,
      min: 11,
      rainChance: 10,
    });
  });
});
