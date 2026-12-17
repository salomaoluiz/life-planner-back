import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripCurrencyDatasource } from './index';

const wallet = {
  count: jest.fn(),
  create: jest.fn(),
  deleteMany: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  updateMany: jest.fn(),
};
const plan = {
  deleteMany: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  updateMany: jest.fn(),
  upsert: jest.fn(),
};
let setup: TripCurrencyDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripCurrencyDatasource,
      { provide: Database, useValue: { client: { tripCurrencyPlan: plan, tripWallet: wallet } } },
    ],
  }).compile();

  setup = module.get(TripCurrencyDatasource);
});

describe('wallets', () => {
  it('SHOULD count, list in mark order and unmark', async () => {
    wallet.count.mockResolvedValue(2);
    wallet.findMany.mockResolvedValue([{ id: 'w1' }]);
    wallet.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    await expect(setup.countWallets('t1')).resolves.toBe(2);
    await expect(setup.findWallets('t1')).resolves.toEqual([{ id: 'w1' }]);
    expect(wallet.findMany).toHaveBeenCalledWith({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: 't1' },
    });
    await expect(setup.unmarkWallet('t1', 'a1')).resolves.toBe(true);
    await expect(setup.unmarkWallet('t1', 'a1')).resolves.toBe(false);
  });

  it('SHOULD create the mark once AND answer the existing one the second time', async () => {
    wallet.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'w1' });
    wallet.create.mockResolvedValue({ id: 'w1' });

    await expect(setup.markWallet('t1', 'a1', 'u1')).resolves.toEqual({
      created: true,
      row: { id: 'w1' },
    });
    expect(wallet.create).toHaveBeenCalledWith({
      data: { account_id: 'a1', marked_by: 'u1', trip_id: 't1' },
    });
    await expect(setup.markWallet('t1', 'a1', 'u1')).resolves.toMatchObject({ created: false });
    expect(wallet.create).toHaveBeenCalledTimes(1);
  });

  it('SHOULD set the opening rate AND answer null when the account is not a wallet', async () => {
    wallet.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    wallet.findUnique.mockResolvedValue({ id: 'w1' });

    await expect(setup.setOpeningRate('t1', 'a1', '5.40')).resolves.toEqual({ id: 'w1' });
    expect(wallet.updateMany).toHaveBeenCalledWith({
      data: { opening_rate: '5.40' },
      where: { account_id: 'a1', trip_id: 't1' },
    });
    await expect(setup.setOpeningRate('t1', 'a2', null)).resolves.toBeNull();
  });
});

describe('plan', () => {
  it('SHOULD read one plan or several', async () => {
    plan.findUnique.mockResolvedValue({ trip_id: 't1' });
    plan.findMany.mockResolvedValue([{ trip_id: 't1' }]);

    await expect(setup.findPlan('t1')).resolves.toEqual({ trip_id: 't1' });
    await expect(setup.findPlansByTrips(['t1'])).resolves.toHaveLength(1);
  });

  it('SHOULD upsert the plan resetting the day of the last alert AND say whether it was created', async () => {
    plan.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ trip_id: 't1' });
    plan.upsert.mockResolvedValue({ trip_id: 't1' });

    const data = { alertRate: '5.50', currency: 'USD', target: 150000 };

    await expect(setup.savePlan('t1', data, 'u1')).resolves.toMatchObject({ created: true });
    await expect(setup.savePlan('t1', data, 'u1')).resolves.toMatchObject({ created: false });
    expect(plan.upsert.mock.calls[0][0].update).toMatchObject({
      alert_last_sent_on: null,
      target_amount: 150000,
    });
  });

  it('SHOULD delete the plan, read the active alerts and store the sent day', async () => {
    plan.deleteMany.mockResolvedValue({ count: 1 });
    plan.findMany.mockResolvedValue([{ trip_id: 't1' }]);

    await expect(setup.deletePlan('t1')).resolves.toBe(true);
    await expect(setup.findActiveAlerts('2026-12-16')).resolves.toHaveLength(1);
    expect(plan.findMany.mock.calls[0][0].where).toEqual({
      alert_rate: { not: null },
      trip: {
        start_date: { gt: new Date('2026-12-16T00:00:00.000Z') },
        status: { notIn: ['CANCELLED', 'DONE', 'IDEA'] },
      },
    });
    await setup.markAlertSent('t1', '2026-12-16');
    expect(plan.updateMany).toHaveBeenCalledWith({
      data: { alert_last_sent_on: new Date('2026-12-16T00:00:00.000Z') },
      where: { trip_id: 't1' },
    });
  });
});

describe('leftover kept (spec 163)', () => {
  it('SHOULD set and clear the mark AND answer null for an account that is not a wallet', async () => {
    wallet.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    wallet.findUnique.mockResolvedValue({ id: 'w1' });

    await expect(setup.setLeftoverKept('t1', 'a1', 'u1')).resolves.toEqual({ id: 'w1' });
    expect(wallet.updateMany.mock.calls[0][0].data).toMatchObject({ leftover_kept_by: 'u1' });
    await expect(setup.setLeftoverKept('t1', 'a1', null)).resolves.toBeNull();
    expect(wallet.updateMany.mock.calls[1][0].data).toEqual({
      leftover_kept_at: null,
      leftover_kept_by: null,
    });
  });
});
