import { ResolveDestinationGeoUseCase } from './index';

const weather = {
  findDestinations: jest.fn(),
  findGeocodes: jest.fn(),
  saveGeocode: jest.fn(),
  setDestinationGeo: jest.fn(),
};
const provider = { searchCities: jest.fn() };
const setup = new ResolveDestinationGeoUseCase(weather as never, provider as never);
const now = new Date('2027-02-01T12:00:00Z');

beforeEach(() => {
  jest.resetAllMocks();
  weather.findGeocodes.mockResolvedValue([]);
});

describe('ResolveDestinationGeoUseCase', () => {
  it('SHOULD resolve the destinations of the trip write', async () => {
    weather.findDestinations.mockResolvedValue([
      { countryCode: 'PT', id: 'd1', name: 'Lisboa', tripId: 't1' },
    ]);
    provider.searchCities.mockResolvedValue([
      {
        admin1: 'Lisboa',
        country: 'Portugal',
        countryCode: 'PT',
        elevation: 2,
        latitude: 38.7,
        longitude: -9.1,
        name: 'Lisboa',
        population: 1,
        sourceId: 1,
        timezone: 'Europe/Lisbon',
      },
    ]);

    await setup.execute({ destinationIds: ['d1'], language: 'pt', now });

    expect(weather.findDestinations).toHaveBeenCalledWith(['d1']);
    expect(weather.setDestinationGeo).toHaveBeenCalledWith(
      'd1',
      expect.objectContaining({ label: 'Lisboa, Lisboa, Portugal', status: 'RESOLVED' }),
      now,
    );
  });

  it('SHOULD do nothing WITHOUT destinations AND never throw WHEN the lookup fails', async () => {
    await setup.execute({ destinationIds: [], language: 'en' });
    expect(weather.findDestinations).not.toHaveBeenCalled();

    weather.findDestinations.mockResolvedValue([
      { countryCode: 'PT', id: 'd1', name: 'X', tripId: 't' },
    ]);
    provider.searchCities.mockRejectedValue(new Error('down'));

    await expect(
      setup.execute({ destinationIds: ['d1'], language: 'en', now }),
    ).resolves.toBeUndefined();
    expect(weather.setDestinationGeo).not.toHaveBeenCalled();
  });
});
