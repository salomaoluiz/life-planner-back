import {
  FINANCE_INBOX_CLEANUP_CRON,
  FINANCE_INBOX_CLEANUP_LOCK_KEY,
  FINANCE_INBOX_CLEANUP_NAME,
  FinanceInboxCleanupJob,
} from './FinanceInboxCleanupJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const database = { withAdvisoryLock: jest.fn() };
const cleanup = { execute: jest.fn() };

async function fire() {
  await scheduler.cron.mock.calls[0][3]();
}
function job(enabled: boolean) {
  return new FinanceInboxCleanupJob(
    scheduler,
    logger,
    { financeInboxCleanupJobEnabled: enabled } as never,
    database as never,
    cleanup as never,
  );
}

beforeEach(() => jest.resetAllMocks());

describe('FinanceInboxCleanupJob', () => {
  it('SHOULD schedule the daily purge in UTC', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledWith(
      FINANCE_INBOX_CLEANUP_NAME,
      FINANCE_INBOX_CLEANUP_CRON,
      'UTC',
      expect.any(Function),
    );
  });

  it('SHOULD log AND schedule nothing WHEN FINANCE_INBOX_CLEANUP_JOB_ENABLED=false', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith('info', 'Finance inbox cleanup job is disabled', {
      module: 'FinanceInboxCleanupJob',
    });
  });

  it('SHOULD purge the closed items under the advisory lock', async () => {
    database.withAdvisoryLock.mockImplementation(async (_key, work) => {
      await work();

      return true;
    });
    cleanup.execute.mockResolvedValue(4);
    job(true).onModuleInit();

    await fire();

    expect(database.withAdvisoryLock).toHaveBeenCalledWith(
      FINANCE_INBOX_CLEANUP_LOCK_KEY,
      expect.any(Function),
    );
    expect(cleanup.execute).toHaveBeenCalledWith({});
    expect(logger.log).toHaveBeenCalledWith('info', 'Finance inbox cleanup ran', {
      deleted: 4,
      module: 'FinanceInboxCleanupJob',
    });
  });

  it('SHOULD log a skip WHEN another instance holds the lock', async () => {
    database.withAdvisoryLock.mockResolvedValue(false);
    job(true).onModuleInit();

    await fire();

    expect(cleanup.execute).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      'info',
      'Finance inbox cleanup skipped: another instance holds the lock',
      { module: 'FinanceInboxCleanupJob' },
    );
  });

  it('SHOULD propagate the cleanup failure to the scheduler', async () => {
    database.withAdvisoryLock.mockImplementation(async (_key, work) => {
      await work();

      return true;
    });
    cleanup.execute.mockRejectedValue(new Error('db down'));
    job(true).onModuleInit();

    await expect(fire()).rejects.toThrow('db down');
  });
});
