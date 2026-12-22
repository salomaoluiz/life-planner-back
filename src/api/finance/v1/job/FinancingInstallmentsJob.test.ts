import {
  FINANCING_INSTALLMENTS_CRON,
  FINANCING_INSTALLMENTS_LOCK_KEY,
  FINANCING_INSTALLMENTS_NAME,
  FINANCING_INSTALLMENTS_TIME_ZONE,
  FinancingInstallmentsJob,
} from './FinancingInstallmentsJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const database = { withAdvisoryLock: jest.fn() };
const materialize = { execute: jest.fn() };

async function fire() {
  await scheduler.cron.mock.calls[0][3]();
}
function job(enabled: boolean) {
  return new FinancingInstallmentsJob(
    scheduler,
    logger,
    { financeFinancingJobEnabled: enabled } as never,
    database as never,
    materialize as never,
  );
}

beforeEach(() => jest.resetAllMocks());

describe('FinancingInstallmentsJob', () => {
  it('SHOULD schedule day 1 at 00:10 in São Paulo', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledWith(
      FINANCING_INSTALLMENTS_NAME,
      '0 10 0 1 * *',
      'America/Sao_Paulo',
      expect.any(Function),
    );
    expect(FINANCING_INSTALLMENTS_CRON).toBe('0 10 0 1 * *');
    expect(FINANCING_INSTALLMENTS_TIME_ZONE).toBe('America/Sao_Paulo');
  });

  it('SHOULD log AND schedule nothing WHEN FINANCE_FINANCING_JOB_ENABLED=false', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith('info', 'Financing installments job is disabled', {
      module: 'FinancingInstallmentsJob',
    });
  });

  it('SHOULD create the missing items for every financing under the advisory lock', async () => {
    database.withAdvisoryLock.mockImplementation(async (_key, work) => {
      await work();

      return true;
    });
    materialize.execute.mockResolvedValue(2);
    job(true).onModuleInit();

    await fire();

    expect(database.withAdvisoryLock).toHaveBeenCalledWith(
      FINANCING_INSTALLMENTS_LOCK_KEY,
      expect.any(Function),
    );
    expect(materialize.execute).toHaveBeenCalledWith({ today: expect.any(String) });
    expect(logger.log).toHaveBeenCalledWith('info', 'Financing installments job ran', {
      created: 2,
      module: 'FinancingInstallmentsJob',
    });
  });

  it('SHOULD skip WHEN another instance holds the lock', async () => {
    database.withAdvisoryLock.mockResolvedValue(false);
    job(true).onModuleInit();

    await fire();

    expect(materialize.execute).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      'info',
      'Financing installments job skipped: another instance holds the lock',
      { module: 'FinancingInstallmentsJob' },
    );
  });
});
