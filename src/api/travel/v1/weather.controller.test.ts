import { WeatherController } from '@api/travel/v1/weather.controller';

const service = { cityCandidates: jest.fn(), get: jest.fn(), setCity: jest.fn() };
const setup = new WeatherController(service as never);
const req = { user: { id: 'user-1' } } as never;
const id = '11111111-1111-4111-8111-111111111111';
const destinationId = '22222222-2222-4222-8222-222222222222';

beforeEach(() => jest.resetAllMocks());

describe('WeatherController', () => {
  it('SHOULD read the weather with the destination and the language of the request', async () => {
    service.get.mockResolvedValue({ days: [] });

    await expect(setup.get(req, id, { destinationId }, 'pt-BR')).resolves.toEqual({ days: [] });
    expect(service.get).toHaveBeenCalledWith('user-1', id, { destinationId }, 'pt');
  });

  it('SHOULD refuse a destination id that is not a uuid', async () => {
    await expect(setup.get(req, id, { destinationId: 'x' })).rejects.toThrow();
  });

  it('SHOULD search the candidates AND set the city', async () => {
    service.cityCandidates.mockResolvedValue({ items: [] });
    service.setCity.mockResolvedValue({ id: destinationId });

    await setup.cityCandidates(req, id, destinationId, { q: ' Santiago ' }, 'en-US');
    await setup.setCity(req, id, destinationId, { sourceId: 7 });

    expect(service.cityCandidates).toHaveBeenCalledWith(
      'user-1',
      id,
      destinationId,
      { q: 'Santiago' },
      'en',
    );
    expect(service.setCity).toHaveBeenCalledWith(
      'user-1',
      id,
      destinationId,
      { sourceId: 7 },
      'en',
    );
  });

  it('SHOULD refuse a body without sourceId or a q that is too short', async () => {
    await expect(setup.setCity(req, id, destinationId, {})).rejects.toThrow();
    await expect(setup.setCity(req, id, destinationId, { q: 'x', sourceId: 1 })).rejects.toThrow();
  });
});
