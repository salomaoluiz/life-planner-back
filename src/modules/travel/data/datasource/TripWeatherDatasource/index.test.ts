import { TripWeatherDatasource } from './index';

const client = {
  $executeRaw: jest.fn(),
  marketDataUsage: { findUnique: jest.fn() },
  tripDestination: { findMany: jest.fn(), update: jest.fn() },
  weatherCallDay: { findUnique: jest.fn() },
  weatherClimateNormal: { deleteMany: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
  weatherForecast: { deleteMany: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
  weatherGeocode: { findMany: jest.fn(), upsert: jest.fn() },
};
const setup = new TripWeatherDatasource({ client } as never);
const now = new Date('2027-02-01T12:00:00Z');

beforeEach(() => jest.clearAllMocks());

describe('TripWeatherDatasource', () => {
  it('SHOULD read each cache table with ONE query for all the keys', async () => {
    await setup.findGeocodes(['a|PT|en', 'b|PT|en']);
    await setup.findForecasts(['1,2', '3,4']);
    await setup.findNormals(['1,2', '3,4'], 2016, 2025);

    expect(client.weatherGeocode.findMany).toHaveBeenCalledWith({
      where: { query_key: { in: ['a|PT|en', 'b|PT|en'] } },
    });
    expect(client.weatherForecast.findMany).toHaveBeenCalledWith({
      where: { location_key: { in: ['1,2', '3,4'] } },
    });
    expect(client.weatherClimateNormal.findMany).toHaveBeenCalledWith({
      where: { from_year: 2016, location_key: { in: ['1,2', '3,4'] }, to_year: 2025 },
    });
  });

  it('SHOULD NOT query WHEN there are no keys', async () => {
    expect(await setup.findForecasts([])).toEqual([]);
    expect(client.weatherForecast.findMany).not.toHaveBeenCalled();
  });

  it('SHOULD upsert the forecast by its location key', async () => {
    const row = {
      daily: [],
      fetched_at: now,
      hourly: [],
      location_key: '1,2',
      timezone: 'Europe/Lisbon',
    };

    await setup.saveForecast(row);

    expect(client.weatherForecast.upsert).toHaveBeenCalledWith({
      create: row,
      update: { daily: [], fetched_at: now, hourly: [], timezone: 'Europe/Lisbon' },
      where: { location_key: '1,2' },
    });
  });

  it('SHOULD read the circuit and the calls of the day', async () => {
    const until = new Date('2027-02-01T12:10:00Z');

    client.marketDataUsage.findUnique.mockResolvedValue({ circuit_open_until: until });
    client.weatherCallDay.findUnique.mockResolvedValue({ calls: 41 });

    expect(await setup.findUsage('2027-02-01', '2027-02')).toEqual({
      callsToday: 41,
      circuitOpenUntil: until,
    });
    expect(client.marketDataUsage.findUnique).toHaveBeenCalledWith({
      where: { provider_month: { month: '2027-02', provider: 'OPEN_METEO' } },
    });
  });

  it('SHOULD default to no circuit and no calls', async () => {
    client.marketDataUsage.findUnique.mockResolvedValue(null);
    client.weatherCallDay.findUnique.mockResolvedValue(null);

    expect(await setup.findUsage('2027-02-01', '2027-02')).toEqual({
      callsToday: 0,
      circuitOpenUntil: null,
    });
  });

  it('SHOULD count the call in the usage table AND in the day table', async () => {
    await setup.recordCall({ at: now, circuitMinutes: 15, day: '2027-02-01', month: '2027-02' });

    expect(client.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('SHOULD write the geo columns of the destination', async () => {
    await setup.setDestinationGeo(
      'dest-1',
      {
        elevation: 2,
        label: 'Lisboa, Lisboa, Portugal',
        latitude: 38.71667,
        longitude: -9.13333,
        sourceId: 2267057,
        status: 'RESOLVED',
        timezone: 'Europe/Lisbon',
      },
      now,
    );

    expect(client.tripDestination.update).toHaveBeenCalledWith({
      data: {
        geo_elevation_m: 2,
        geo_label: 'Lisboa, Lisboa, Portugal',
        geo_latitude: 38.71667,
        geo_longitude: -9.13333,
        geo_resolved_at: now,
        geo_source_id: 2267057,
        geo_status: 'RESOLVED',
        geo_timezone: 'Europe/Lisbon',
      },
      where: { id: 'dest-1' },
    });
  });

  it('SHOULD delete forecasts older than 7 days AND normals of old ranges', async () => {
    await setup.deleteOldWeather(now, 2024);

    expect(client.weatherForecast.deleteMany).toHaveBeenCalledWith({
      where: { fetched_at: { lt: new Date('2027-01-25T12:00:00Z') } },
    });
    expect(client.weatherClimateNormal.deleteMany).toHaveBeenCalledWith({
      where: { to_year: { lt: 2024 } },
    });
  });
});
