import { TripWeatherCleanupJob } from './TripWeatherCleanupJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const database = { withAdvisoryLock: jest.fn() };
const cleanup = { execute: jest.fn() };

function job(enabled: boolean): TripWeatherCleanupJob {
  return new TripWeatherCleanupJob(
    scheduler,
    logger,
    { weatherEnabled: enabled } as never,
    database as never,
    cleanup as never,
  );
}

beforeEach(() => jest.resetAllMocks());

describe('TripWeatherCleanupJob', () => {
  it('SHOULD run daily at 04:30 São Paulo time', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledWith(
      'trip-weather-cleanup',
      '0 30 4 * * *',
      'America/Sao_Paulo',
      expect.any(Function),
    );
  });

  it('SHOULD NOT schedule WHEN weather is disabled', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
  });

  it('SHOULD clean up under the advisory lock AND report a skipped run', async () => {
    database.withAdvisoryLock.mockImplementation(
      async (_key: number, work: () => Promise<void>) => {
        await work();

        return true;
      },
    );
    job(true).onModuleInit();
    await scheduler.cron.mock.calls[0][3]();

    expect(cleanup.execute).toHaveBeenCalledTimes(1);

    database.withAdvisoryLock.mockResolvedValue(false);
    await scheduler.cron.mock.calls[0][3]();

    expect(cleanup.execute).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenLastCalledWith(
      'info',
      expect.stringContaining('skipped'),
      expect.anything(),
    );
  });
});
