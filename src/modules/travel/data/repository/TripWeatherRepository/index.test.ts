import { TripDestinationGeoStatus } from '@travel/domain/enum';

import { TripWeatherRepository } from './index';

const datasource = {
  deleteOldWeather: jest.fn(),
  findDestinations: jest.fn(),
  findForecasts: jest.fn(),
  findGeocodes: jest.fn(),
  findNormals: jest.fn(),
  findUsage: jest.fn(),
  recordCall: jest.fn(),
  saveForecast: jest.fn(),
  saveGeocode: jest.fn(),
  saveNormals: jest.fn(),
  setDestinationGeo: jest.fn(),
};
const setup = new TripWeatherRepository(datasource as never);
const at = new Date('2027-02-01T12:00:00Z');
const city = {
  admin1: 'Lisboa',
  country: 'Portugal',
  countryCode: 'PT',
  elevation: 2,
  latitude: 38.71667,
  longitude: -9.13333,
  name: 'Lisboa',
  population: 1,
  sourceId: 2267057,
  timezone: 'Europe/Lisbon',
};

beforeEach(() => jest.clearAllMocks());

describe('TripWeatherRepository', () => {
  it('SHOULD map the stored forecast rows to the domain', async () => {
    datasource.findForecasts.mockResolvedValue([
      {
        daily: [{ date: '2027-02-01' }],
        fetched_at: at,
        hourly: [],
        location_key: '1,2',
        timezone: 'Europe/Lisbon',
      },
    ]);

    expect(await setup.findForecasts(['1,2'])).toEqual([
      {
        daily: [{ date: '2027-02-01' }],
        fetchedAt: at,
        hourly: [],
        locationKey: '1,2',
        timezone: 'Europe/Lisbon',
      },
    ]);
  });

  it('SHOULD save a forecast, a geocode and normals with the column names', async () => {
    await setup.saveForecast({
      daily: [],
      fetchedAt: at,
      hourly: [],
      locationKey: '1,2',
      timezone: 'UTC',
    });
    await setup.saveGeocode({ fetchedAt: at, queryKey: 'a|PT|en', results: [city] });
    await setup.saveNormals({
      days: [],
      fetchedAt: at,
      fromYear: 2016,
      locationKey: '1,2',
      toYear: 2025,
    });

    expect(datasource.saveForecast).toHaveBeenCalledWith({
      daily: [],
      fetched_at: at,
      hourly: [],
      location_key: '1,2',
      timezone: 'UTC',
    });
    expect(datasource.saveGeocode).toHaveBeenCalledWith({
      fetched_at: at,
      query_key: 'a|PT|en',
      results: [city],
    });
    expect(datasource.saveNormals).toHaveBeenCalledWith({
      days: [],
      fetched_at: at,
      from_year: 2016,
      location_key: '1,2',
      to_year: 2025,
    });
  });

  it('SHOULD map the destinations to resolve', async () => {
    datasource.findDestinations.mockResolvedValue([
      { country_code: 'PT', id: 'd1', name: 'Lisboa', trip_id: 't1' },
    ]);

    expect(await setup.findDestinations(['d1'])).toEqual([
      { countryCode: 'PT', id: 'd1', name: 'Lisboa', tripId: 't1' },
    ]);
  });

  it('SHOULD store a resolved city as geo columns', async () => {
    await setup.setDestinationGeo(
      'd1',
      { city, label: 'Lisboa, Lisboa, Portugal', status: TripDestinationGeoStatus.RESOLVED },
      at,
    );

    expect(datasource.setDestinationGeo).toHaveBeenCalledWith(
      'd1',
      {
        elevation: 2,
        label: 'Lisboa, Lisboa, Portugal',
        latitude: 38.71667,
        longitude: -9.13333,
        sourceId: 2267057,
        status: 'RESOLVED',
        timezone: 'Europe/Lisbon',
      },
      at,
    );
  });

  it('SHOULD clear the geo columns WHEN no city was found', async () => {
    await setup.setDestinationGeo(
      'd1',
      { city: null, label: null, status: TripDestinationGeoStatus.NOT_FOUND },
      at,
    );

    expect(datasource.setDestinationGeo).toHaveBeenCalledWith(
      'd1',
      {
        elevation: null,
        label: null,
        latitude: null,
        longitude: null,
        sourceId: null,
        status: 'NOT_FOUND',
        timezone: null,
      },
      at,
    );
  });

  it('SHOULD read the usage of the São Paulo day AND record a call with its month', async () => {
    datasource.findUsage.mockResolvedValue({ callsToday: 3, circuitOpenUntil: null });

    expect(await setup.findUsage('2027-02-01')).toEqual({ callsToday: 3, circuitOpenUntil: null });
    expect(datasource.findUsage).toHaveBeenCalledWith('2027-02-01', '2027-02');

    await setup.recordCall({ at, circuitMinutes: 15, day: '2027-02-01', errorCode: 'FAILED' });

    expect(datasource.recordCall).toHaveBeenCalledWith({
      at,
      circuitMinutes: 15,
      day: '2027-02-01',
      errorCode: 'FAILED',
      month: '2027-02',
    });
  });

  it('SHOULD delete the old weather AND keep the normals of the last 2 years', async () => {
    await setup.deleteOldWeather(at);

    expect(datasource.deleteOldWeather).toHaveBeenCalledWith(at, 2025);
  });
});
