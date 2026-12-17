import { TripCurrencyRepository } from './index';

const datasource = {
  countWallets: jest.fn(),
  deletePlan: jest.fn(),
  findActiveAlerts: jest.fn(),
  findPlan: jest.fn(),
  findPlansByTrips: jest.fn(),
  findWallets: jest.fn(),
  markAlertSent: jest.fn(),
  markWallet: jest.fn(),
  savePlan: jest.fn(),
  setLeftoverKept: jest.fn(),
  setOpeningRate: jest.fn(),
  unmarkWallet: jest.fn(),
};
function decimal(value: string) {
  return { toFixed: () => value, toString: () => value };
}
const planRow = {
  alert_last_sent_on: new Date('2026-12-15T00:00:00.000Z'),
  alert_rate: decimal('5.500000'),
  currency: 'USD',
  target_amount: 150000,
  trip_id: 't1',
  updated_at: new Date('2026-12-15T10:00:00.000Z'),
};
const walletRow = {
  account_id: 'a1',
  created_at: new Date('2026-12-15T10:00:00.000Z'),
  id: 'w1',
  leftover_kept_at: null,
  marked_by: 'u1',
  opening_rate: decimal('5.400000'),
  trip_id: 't1',
};
const setup = new TripCurrencyRepository(datasource as never);

beforeEach(() => jest.resetAllMocks());

describe('TripCurrencyRepository', () => {
  it('SHOULD map plans with the alert and the sent day, or null', async () => {
    datasource.findPlan.mockResolvedValueOnce(planRow).mockResolvedValueOnce(null);
    datasource.findPlansByTrips.mockResolvedValue([
      { ...planRow, alert_last_sent_on: null, alert_rate: null },
    ]);

    await expect(setup.findPlan('t1')).resolves.toMatchObject({
      alertLastSentOn: '2026-12-15',
      alertRate: '5.500000',
      targetAmount: 150000,
    });
    await expect(setup.findPlan('t1')).resolves.toBeNull();
    await expect(setup.findPlansByTrips(['t1'])).resolves.toEqual([
      expect.objectContaining({ alertLastSentOn: null, alertRate: null }),
    ]);
  });

  it('SHOULD map the wallets and the mark result', async () => {
    datasource.findWallets.mockResolvedValue([walletRow, { ...walletRow, opening_rate: null }]);
    datasource.markWallet.mockResolvedValue({ created: true, row: walletRow });
    datasource.setOpeningRate.mockResolvedValueOnce(walletRow).mockResolvedValueOnce(null);

    await expect(setup.findWallets('t1')).resolves.toEqual([
      expect.objectContaining({ accountId: 'a1', openingRate: '5.400000' }),
      expect.objectContaining({ openingRate: null }),
    ]);
    await expect(setup.markWallet('t1', 'a1', 'u1')).resolves.toMatchObject({
      created: true,
      wallet: { id: 'w1' },
    });
    await expect(setup.setOpeningRate('t1', 'a1', '5.40')).resolves.toMatchObject({ id: 'w1' });
    await expect(setup.setOpeningRate('t1', 'a2', null)).resolves.toBeNull();
  });

  it('SHOULD save a plan AND map the active alerts with the traveler ids', async () => {
    datasource.savePlan.mockResolvedValue({ created: false, row: planRow });
    datasource.findActiveAlerts.mockResolvedValue([
      {
        ...planRow,
        trip: {
          end_date: new Date('2027-05-20T00:00:00.000Z'),
          name: 'New York',
          owner: 'USER',
          owner_id: 'u1',
          start_date: new Date('2027-05-10T00:00:00.000Z'),
          travelers: [{ user_id: 'u1' }, { user_id: null }],
        },
      },
    ]);

    await expect(
      setup.savePlan('t1', { alertRate: '5.50', currency: 'USD', target: 150000 }, 'u1'),
    ).resolves.toMatchObject({ created: false, plan: { currency: 'USD' } });
    await expect(setup.findActiveAlerts('2026-12-16')).resolves.toEqual([
      expect.objectContaining({
        alertRate: '5.500000',
        endDate: '2027-05-20',
        startDate: '2027-05-10',
        tripName: 'New York',
        userIds: ['u1'],
      }),
    ]);
  });

  it('SHOULD delegate counting, deleting, unmarking and the sent day', async () => {
    datasource.countWallets.mockResolvedValue(3);
    datasource.deletePlan.mockResolvedValue(true);
    datasource.unmarkWallet.mockResolvedValue(true);

    await expect(setup.countWallets('t1')).resolves.toBe(3);
    await expect(setup.deletePlan('t1')).resolves.toBe(true);
    await expect(setup.unmarkWallet('t1', 'a1')).resolves.toBe(true);
    await setup.markAlertSent('t1', '2026-12-16');
    expect(datasource.markAlertSent).toHaveBeenCalledWith('t1', '2026-12-16');
  });
});

describe('setLeftoverKept (spec 163)', () => {
  it('SHOULD map the wallet or answer null', async () => {
    datasource.setLeftoverKept.mockResolvedValueOnce(walletRow).mockResolvedValueOnce(null);

    await expect(setup.setLeftoverKept('t1', 'a1', 'u1')).resolves.toMatchObject({
      accountId: 'a1',
      leftoverKeptAt: null,
    });
    await expect(setup.setLeftoverKept('t1', 'a1', null)).resolves.toBeNull();
  });
});
