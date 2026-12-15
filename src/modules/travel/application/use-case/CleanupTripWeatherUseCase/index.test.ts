import { CleanupTripWeatherUseCase } from './index';

const weather = { deleteOldWeather: jest.fn() };
const setup = new CleanupTripWeatherUseCase(weather as never);

describe('CleanupTripWeatherUseCase', () => {
  it('SHOULD delete the old forecasts and the old climate normals at the given time', async () => {
    const now = new Date('2027-02-01T07:00:00Z');

    await setup.execute({ now });

    expect(weather.deleteOldWeather).toHaveBeenCalledWith(now);
  });

  it('SHOULD default to the current time', async () => {
    await setup.execute({});

    expect(weather.deleteOldWeather).toHaveBeenLastCalledWith(expect.any(Date));
  });
});
