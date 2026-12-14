import { WeatherUnavailableError } from '@travel/domain/port/IWeatherProvider';

import { WeatherProvider } from './index';

const repository = { findUsage: jest.fn(), recordCall: jest.fn() };
const client = { getDailyHistory: jest.fn(), getForecast: jest.fn(), searchCities: jest.fn() };
function env(overrides: Record<string, unknown> = {}) {
  return {
    weatherCircuitMinutes: 15,
    weatherDailyCallLimit: 2000,
    weatherEnabled: true,
    ...overrides,
  } as never;
}
const forecast = { daily: [], hourly: [], timezone: 'Europe/Lisbon' };

beforeEach(() => {
  jest.clearAllMocks();
  repository.findUsage.mockResolvedValue({ callsToday: 0, circuitOpenUntil: null });
  client.getForecast.mockResolvedValue(forecast);
});

describe('WeatherProvider', () => {
  it('SHOULD call the provider AND count the call WHEN allowed', async () => {
    const provider = new WeatherProvider(client as never, repository as never, env());

    expect(await provider.getForecast(1, 2)).toBe(forecast);
    expect(client.getForecast).toHaveBeenCalledWith(1, 2);
    expect(repository.recordCall).toHaveBeenCalledWith(
      expect.objectContaining({ circuitMinutes: 15, errorCode: undefined }),
    );
  });

  it('SHOULD refuse WITHOUT a call WHEN weather is disabled', async () => {
    const provider = new WeatherProvider(
      client as never,
      repository as never,
      env({ weatherEnabled: false }),
    );

    await expect(provider.getForecast(1, 2)).rejects.toMatchObject({ reason: 'DISABLED' });
    expect(client.getForecast).not.toHaveBeenCalled();
  });

  it('SHOULD refuse WITHOUT a call WHEN the circuit is open', async () => {
    repository.findUsage.mockResolvedValue({
      callsToday: 0,
      circuitOpenUntil: new Date(Date.now() + 60_000),
    });
    const provider = new WeatherProvider(client as never, repository as never, env());

    await expect(provider.getForecast(1, 2)).rejects.toMatchObject({ reason: 'CIRCUIT_OPEN' });
    expect(client.getForecast).not.toHaveBeenCalled();
  });

  it('SHOULD call again WHEN the circuit window already passed', async () => {
    repository.findUsage.mockResolvedValue({
      callsToday: 0,
      circuitOpenUntil: new Date(Date.now() - 60_000),
    });
    const provider = new WeatherProvider(client as never, repository as never, env());

    expect(await provider.getForecast(1, 2)).toBe(forecast);
  });

  it('SHOULD refuse WITHOUT a call WHEN the daily cap is reached', async () => {
    repository.findUsage.mockResolvedValue({ callsToday: 2000, circuitOpenUntil: null });
    const provider = new WeatherProvider(client as never, repository as never, env());

    await expect(provider.getForecast(1, 2)).rejects.toMatchObject({ reason: 'DAILY_LIMIT' });
    expect(client.getForecast).not.toHaveBeenCalled();
  });

  it('SHOULD record the failure AND throw unavailable WHEN the provider fails', async () => {
    client.getForecast.mockRejectedValue(new Error('timeout'));
    const provider = new WeatherProvider(client as never, repository as never, env());

    await expect(provider.getForecast(1, 2)).rejects.toBeInstanceOf(WeatherUnavailableError);
    expect(repository.recordCall).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'FAILED' }),
    );
  });

  it('SHOULD still answer WHEN counting the call fails', async () => {
    repository.recordCall.mockRejectedValue(new Error('db'));
    const provider = new WeatherProvider(client as never, repository as never, env());

    expect(await provider.getForecast(1, 2)).toBe(forecast);
  });

  it('SHOULD gate the city search and the history the same way', async () => {
    client.searchCities.mockResolvedValue([]);
    client.getDailyHistory.mockResolvedValue([]);
    const provider = new WeatherProvider(client as never, repository as never, env());

    await provider.searchCities('Lisboa', 'PT', 5, 'pt');
    await provider.getDailyHistory(1, 2, '2016-01-01', '2025-12-31');

    expect(client.searchCities).toHaveBeenCalledWith('Lisboa', 'PT', 5, 'pt');
    expect(client.getDailyHistory).toHaveBeenCalledWith(1, 2, '2016-01-01', '2025-12-31');
    expect(repository.recordCall).toHaveBeenCalledTimes(2);
  });
});
