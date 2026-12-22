import {
  FINANCE_GOAL_ITEMS_CRON,
  FINANCE_GOAL_ITEMS_LOCK_KEY,
  FINANCE_GOAL_ITEMS_NAME,
  FINANCE_GOAL_ITEMS_TIME_ZONE,
  FinanceGoalItemsJob,
} from './FinanceGoalItemsJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const database = { withAdvisoryLock: jest.fn() };
const materialize = { execute: jest.fn() };

async function fire() {
  await scheduler.cron.mock.calls[0][3]();
}
function job(enabled: boolean) {
  return new FinanceGoalItemsJob(
    scheduler,
    logger,
    { financeGoalJobEnabled: enabled } as never,
    database as never,
    materialize as never,
  );
}

beforeEach(() => jest.resetAllMocks());

describe('FinanceGoalItemsJob', () => {
  it('SHOULD schedule day 1 at 00:15 in São Paulo', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledWith(
      FINANCE_GOAL_ITEMS_NAME,
      '0 15 0 1 * *',
      'America/Sao_Paulo',
      expect.any(Function),
    );
    expect(FINANCE_GOAL_ITEMS_CRON).toBe('0 15 0 1 * *');
    expect(FINANCE_GOAL_ITEMS_TIME_ZONE).toBe('America/Sao_Paulo');
  });

  it('SHOULD log AND schedule nothing WHEN FINANCE_GOAL_JOB_ENABLED=false', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith('info', 'Finance goal items job is disabled', {
      module: 'FinanceGoalItemsJob',
    });
  });

  it('SHOULD create the missing items for every goal under the advisory lock', async () => {
    database.withAdvisoryLock.mockImplementation(async (_key, work) => {
      await work();

      return true;
    });
    materialize.execute.mockResolvedValue({ created: 2, ownerIds: [] });
    job(true).onModuleInit();

    await fire();

    expect(database.withAdvisoryLock).toHaveBeenCalledWith(
      FINANCE_GOAL_ITEMS_LOCK_KEY,
      expect.any(Function),
    );
    expect(materialize.execute).toHaveBeenCalledWith({ today: expect.any(String) });
    expect(logger.log).toHaveBeenCalledWith('info', 'Finance goal items job ran', {
      created: 2,
      module: 'FinanceGoalItemsJob',
    });
  });

  it('SHOULD skip WHEN another instance holds the lock', async () => {
    database.withAdvisoryLock.mockResolvedValue(false);
    job(true).onModuleInit();

    await fire();

    expect(materialize.execute).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      'info',
      'Finance goal items job skipped: another instance holds the lock',
      { module: 'FinanceGoalItemsJob' },
    );
  });
});
