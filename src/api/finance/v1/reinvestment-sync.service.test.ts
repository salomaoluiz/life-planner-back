import { ReinvestmentSyncService } from './reinvestment-sync.service';

const findSettings = { execute: jest.fn() };
const getTotals = { execute: jest.fn() };
const sync = { execute: jest.fn() };
const getLocale = { execute: jest.fn() };
const service = new ReinvestmentSyncService(
  findSettings as never,
  sync as never,
  getLocale as never,
  { get: () => getTotals } as never,
);
const params = {
  actorUserId: 'user-1',
  months: ['2026-12'],
  owner: 'USER' as never,
  ownerId: 'user-1',
};

beforeEach(() => jest.resetAllMocks());

describe('ReinvestmentSyncService', () => {
  it('SHOULD short-circuit after ONE settings read when reinvestment is off (no locale, totals OR sync)', async () => {
    findSettings.execute.mockResolvedValue(undefined);

    await service.sync(params);

    expect(findSettings.execute).toHaveBeenCalledWith({
      owner: params.owner,
      ownerId: params.ownerId,
    });
    expect(getLocale.execute).not.toHaveBeenCalled();
    expect(getTotals.execute).not.toHaveBeenCalled();
    expect(sync.execute).not.toHaveBeenCalled();

    findSettings.execute.mockResolvedValue({ enabled: false });
    await service.sync(params);
    expect(getTotals.execute).not.toHaveBeenCalled();
  });

  it('SHOULD do nothing without months', async () => {
    await service.sync({ ...params, months: [] });

    expect(findSettings.execute).not.toHaveBeenCalled();
  });

  it('SHOULD resolve the actor locale, read the totals ONCE and sync each month in the same transaction', async () => {
    findSettings.execute.mockResolvedValue({ enabled: true });
    getLocale.execute.mockResolvedValue('en-US');
    getTotals.execute.mockResolvedValue([
      { missingFxCount: 1, month: '2026-11', totalCents: 12000 },
      { missingFxCount: 0, month: '2026-12', totalCents: 28000 },
    ]);

    await service.sync({ ...params, months: ['2026-12', '2026-11', '2026-12'] });

    expect(getLocale.execute).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(getTotals.execute).toHaveBeenCalledWith({
      months: ['2026-11', '2026-12'],
      owner: params.owner,
      ownerId: params.ownerId,
    });
    expect(sync.execute).toHaveBeenCalledTimes(2);
    expect(sync.execute).toHaveBeenNthCalledWith(1, {
      locale: 'en-US',
      missingFxCount: 1,
      month: '2026-11',
      owner: params.owner,
      ownerId: params.ownerId,
      totalCents: 12000,
    });
    expect(sync.execute).toHaveBeenNthCalledWith(2, {
      locale: 'en-US',
      missingFxCount: 0,
      month: '2026-12',
      owner: params.owner,
      ownerId: params.ownerId,
      totalCents: 28000,
    });
  });

  it('SHOULD use the USER owner preferences WHEN there is no actor user', async () => {
    findSettings.execute.mockResolvedValue({ enabled: true });
    getLocale.execute.mockResolvedValue('en-US');
    getTotals.execute.mockResolvedValue([]);

    await service.sync({
      months: ['2026-12'],
      owner: 'USER' as never,
      ownerId: 'owner-user-1',
    });

    expect(getLocale.execute).toHaveBeenCalledWith({ userId: 'owner-user-1' });
  });

  it('SHOULD default to pt-BR for a family owner with no actor user (no locale read)', async () => {
    findSettings.execute.mockResolvedValue({ enabled: true });
    getTotals.execute.mockResolvedValue([
      { missingFxCount: 0, month: '2026-12', totalCents: 5000 },
    ]);

    await service.sync({
      months: ['2026-12'],
      owner: 'FAMILY' as never,
      ownerId: 'family-1',
    });

    expect(getLocale.execute).not.toHaveBeenCalled();
    expect(sync.execute).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'pt-BR', owner: 'FAMILY', ownerId: 'family-1' }),
    );
  });
});
