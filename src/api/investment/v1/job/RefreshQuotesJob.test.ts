import { RefreshQuotesJob, SCHEDULES } from './RefreshQuotesJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const refresh = { execute: jest.fn() };

function job(enabled: boolean, minIntervalMs = 0) {
  return new RefreshQuotesJob(
    scheduler,
    logger,
    { investmentQuotesJobEnabled: enabled, investmentQuotesMinIntervalMs: minIntervalMs } as never,
    refresh as never,
  );
}

beforeEach(() => jest.clearAllMocks());

describe('RefreshQuotesJob', () => {
  it('SHOULD register the B3, US and USD-BRL schedules in their time zones', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledTimes(SCHEDULES.length);
    expect(scheduler.cron).toHaveBeenCalledWith(
      'quotes-b3-intraday',
      '0 5 11,13,15 * * 1-5',
      'America/Sao_Paulo',
      expect.any(Function),
    );
    expect(scheduler.cron).toHaveBeenCalledWith(
      'quotes-us-close',
      '0 45 16 * * 1-5',
      'America/New_York',
      expect.any(Function),
    );
    expect(scheduler.cron).toHaveBeenCalledWith(
      'quotes-fx-close',
      '0 30 18 * * 1-5',
      'America/Sao_Paulo',
      expect.any(Function),
    );
  });

  it('SHOULD run B3 and FX at 11:05, 13:05, 15:05 and 18:30 only (spec 132 FR 7)', () => {
    function hours(target: string): string[] {
      return SCHEDULES.filter((schedule) => schedule.target === target).map(
        (schedule) => schedule.cron,
      );
    }

    expect(hours('B3')).toEqual(['0 5 11,13,15 * * 1-5', '0 30 18 * * 1-5']);
    expect(hours('FX')).toEqual(['0 5 11,13,15 * * 1-5', '0 30 18 * * 1-5']);
    expect(hours('US')).toEqual(['0 5 10-16 * * 1-5', '0 45 16 * * 1-5']);
  });

  it('SHOULD run the refresh use case with the target and close flag of each schedule', async () => {
    job(true).onModuleInit();

    const closeCall = scheduler.cron.mock.calls.find(([name]) => name === 'quotes-b3-close');
    await closeCall?.[3]();
    const hourlyCall = scheduler.cron.mock.calls.find(([name]) => name === 'quotes-us-hourly');
    await hourlyCall?.[3]();

    expect(refresh.execute).toHaveBeenNthCalledWith(1, { closeRun: true, target: 'B3' });
    expect(refresh.execute).toHaveBeenNthCalledWith(2, { closeRun: false, target: 'US' });
  });

  it('SHOULD register nothing WHEN INVESTMENT_QUOTES_JOB_ENABLED is false', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith('info', expect.any(String), expect.any(Object));
  });

  describe('minimum interval', () => {
    function run(name: string) {
      return scheduler.cron.mock.calls.find(([scheduleName]) => scheduleName === name)?.[3]();
    }

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('SHOULD skip a tick of the same target WHEN it ran less than the minimum interval ago', async () => {
      job(true, 4 * 3600_000).onModuleInit();

      await run('quotes-b3-intraday');
      jest.advanceTimersByTime(3600_000);
      await run('quotes-b3-intraday');
      await run('quotes-b3-close');

      expect(refresh.execute).toHaveBeenCalledTimes(1);
      expect(logger.log).toHaveBeenCalledWith('info', expect.any(String), expect.any(Object));
    });

    it('SHOULD run again WHEN the minimum interval has elapsed', async () => {
      job(true, 4 * 3600_000).onModuleInit();

      await run('quotes-b3-intraday');
      jest.advanceTimersByTime(4 * 3600_000);
      await run('quotes-b3-intraday');

      expect(refresh.execute).toHaveBeenCalledTimes(2);
    });

    it('SHOULD track each target on its own', async () => {
      job(true, 4 * 3600_000).onModuleInit();

      await run('quotes-b3-intraday');
      await run('quotes-us-hourly');

      expect(refresh.execute).toHaveBeenCalledTimes(2);
    });

    it('SHOULD never skip WHEN the minimum interval is 0', async () => {
      job(true).onModuleInit();

      await run('quotes-b3-intraday');
      await run('quotes-b3-intraday');

      expect(refresh.execute).toHaveBeenCalledTimes(2);
    });
  });
});
