import { TripAttachmentSweepJob } from './TripAttachmentSweepJob';

const scheduler = { cron: jest.fn() };
const logger = { log: jest.fn() };
const database = { withAdvisoryLock: jest.fn() };
const sweep = { execute: jest.fn() };

function job(enabled: boolean): TripAttachmentSweepJob {
  return new TripAttachmentSweepJob(
    scheduler,
    logger,
    { fileSweepJobEnabled: enabled } as never,
    database as never,
    sweep as never,
  );
}

beforeEach(() => jest.resetAllMocks());

describe('TripAttachmentSweepJob', () => {
  it('SHOULD run daily at 04:00 São Paulo time (spec 152 FR 18)', () => {
    job(true).onModuleInit();

    expect(scheduler.cron).toHaveBeenCalledWith(
      'trip-attachment-sweep',
      '0 0 4 * * *',
      'America/Sao_Paulo',
      expect.any(Function),
    );
  });

  it('SHOULD sweep under the advisory lock AND report a skipped run', async () => {
    sweep.execute.mockResolvedValue({ deleted: 2 });
    database.withAdvisoryLock.mockImplementation(
      async (_key: number, work: () => Promise<void>) => {
        await work();

        return true;
      },
    );
    job(true).onModuleInit();
    await scheduler.cron.mock.calls[0][3]();

    expect(sweep.execute).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith(
      'info',
      'Attachment sweep finished',
      expect.objectContaining({ deleted: 2 }),
    );

    database.withAdvisoryLock.mockResolvedValue(false);
    await scheduler.cron.mock.calls[0][3]();

    expect(logger.log).toHaveBeenLastCalledWith(
      'info',
      expect.stringContaining('skipped'),
      expect.anything(),
    );
  });

  it('SHOULD register nothing WHEN disabled', () => {
    job(false).onModuleInit();

    expect(scheduler.cron).not.toHaveBeenCalled();
  });
});
