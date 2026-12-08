import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FinanceTripRepository } from './index';

const datasource = {
  countRows: jest.fn(),
  findCandidates: jest.fn(),
  findGroups: jest.fn(),
  findPopularCategoryIds: jest.fn(),
  findRowById: jest.fn(),
  findRows: jest.fn(),
  findRowsByTrips: jest.fn(),
  linkGroups: jest.fn(),
  unlinkRow: jest.fn(),
  unlinkUserFromFamilyTrips: jest.fn(),
};
const record = {
  account: { name: 'Wallet' },
  amount_estimated: false,
  category: { icon: 'cart', icon_color: '#112233', name: 'Food', system_key: 'TRANSFER_OUT' },
  category_id: 'cat-1',
  created_at: new Date('2027-01-01T00:00:00Z'),
  credit_card: null,
  currency: 'BRL',
  date: new Date('2027-03-10T00:00:00Z'),
  description: 'Dinner',
  fx_rate: null,
  fx_rate_source: null,
  id: 'row-1',
  installment_number: 3,
  installment_plan: { installment_count: 10 },
  installment_plan_id: 'plan-1',
  occurrence_number: null,
  original_amount: null,
  original_currency: null,
  owner: 'FAMILY',
  owner_id: 'fam-1',
  projected: false,
  recurrence_id: null,
  split: null,
  split_id: null,
  transfer: { description: 'Buy euros' },
  transfer_id: 'tr-1',
  type: 'EXPENSE',
  value: 1000,
};
let setup: FinanceTripRepository;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new FinanceTripRepository(datasource as never);
});

describe('FinanceTripRepository', () => {
  it('SHOULD map the rows of several trips AND keep the trip id (spec 148)', async () => {
    datasource.findRowsByTrips.mockResolvedValue([{ ...record, trip_id: 't1' }]);

    const [entry] = await setup.findRowsByTrips(['t1']);

    expect(entry.tripId).toBe('t1');
    expect(entry.row).toMatchObject({ date: '2027-03-10', owner: 'FAMILY' });
  });

  it('SHOULD map a stored row to the domain row', async () => {
    datasource.findRows.mockResolvedValue([record]);
    datasource.findRowById.mockResolvedValueOnce(record).mockResolvedValueOnce(null);

    const [row] = await setup.findRows('t1');

    expect(row).toMatchObject({
      accountName: 'Wallet',
      cardTitle: null,
      date: '2027-03-10',
      installmentCount: 10,
      owner: 'FAMILY',
      systemKey: SystemCategoryKey.TRANSFER_OUT,
      transferDescription: 'Buy euros',
      type: 'EXPENSE',
    });
    expect(row).toMatchObject({ amountEstimated: false, local: null });
    expect(await setup.findRowById('t1', 'row-1')).toMatchObject({ id: 'row-1' });
    expect(await setup.findRowById('t1', 'none')).toBeNull();
  });

  it('SHOULD map the local-currency columns of an estimated row (spec 145)', async () => {
    datasource.findRows.mockResolvedValue([
      {
        ...record,
        amount_estimated: true,
        fx_rate: { toFixed: () => '6.123400' },
        fx_rate_source: 'AWESOMEAPI',
        original_amount: 3850,
        original_currency: 'EUR',
      },
    ]);

    const [row] = await setup.findRows('t1');

    expect(row).toMatchObject({
      amountEstimated: true,
      local: {
        fxRate: '6.123400',
        fxRateSource: 'AWESOMEAPI',
        originalAmount: 3850,
        originalCurrency: 'EUR',
      },
    });
  });

  it('SHOULD map a row without a system category AND without relations', async () => {
    datasource.findRows.mockResolvedValue([
      { ...record, category: { ...record.category, system_key: null }, installment_plan: null },
    ]);

    const [row] = await setup.findRows('t1');

    expect(row.systemKey).toBeNull();
    expect(row.installmentCount).toBeNull();
  });

  it('SHOULD map the groups AND hand the refs in the datasource shape', async () => {
    datasource.findGroups.mockResolvedValue([
      {
        external_lock: true,
        group_id: 'g1',
        group_type: 'SPLIT',
        owner: 'USER',
        owner_id: 'u1',
        stock_purchase: true,
        system_row: false,
        trip_id: null,
      },
    ]);

    const groups = await setup.findGroups([{ groupId: 'g1', groupType: TripGroupType.SPLIT }]);

    expect(datasource.findGroups).toHaveBeenCalledWith([{ group_id: 'g1', group_type: 'SPLIT' }]);
    expect(groups).toEqual([
      {
        externallyLocked: true,
        groupId: 'g1',
        groupType: TripGroupType.SPLIT,
        owner: 'USER',
        ownerId: 'u1',
        stockPurchase: true,
        systemRow: false,
        tripId: null,
      },
    ]);
  });

  it('SHOULD map the candidates with their optional parts', async () => {
    datasource.findCandidates.mockResolvedValue([
      {
        currency: 'BRL',
        d: new Date('2027-02-01T00:00:00Z'),
        description: 'Flights',
        frequency_interval: null,
        frequency_unit: null,
        group_id: 'p1',
        group_type: 'INSTALLMENT_PLAN',
        installment_count: 10,
        owner: 'FAMILY',
        owner_id: 'f1',
        projected: true,
        source_name: 'Visa',
        value: 138000,
      },
      {
        currency: 'BRL',
        d: new Date('2027-02-02T00:00:00Z'),
        description: 'Rent',
        frequency_interval: 1,
        frequency_unit: 'MONTH',
        group_id: 's1',
        group_type: 'RECURRENCE',
        installment_count: null,
        owner: 'USER',
        owner_id: 'u1',
        projected: false,
        source_name: null,
        value: 5000,
      },
    ]);

    const [plan, series] = await setup.findCandidates({
      from: '2027-01-01',
      limit: 30,
      owners: [],
      to: '2027-03-01',
    });

    expect(plan).toMatchObject({
      date: '2027-02-01',
      installmentCount: 10,
      projected: true,
      sourceName: 'Visa',
    });
    expect(series).toMatchObject({ frequency: { interval: 1, unit: 'MONTH' } });
    expect(series).not.toHaveProperty('sourceName');
    expect(series).not.toHaveProperty('projected');
  });

  it('SHOULD delegate the writes AND the counts', async () => {
    datasource.countRows.mockResolvedValue(2);
    datasource.linkGroups.mockResolvedValue(7);
    datasource.unlinkRow.mockResolvedValue(true);
    datasource.unlinkUserFromFamilyTrips.mockResolvedValue(1);

    await expect(setup.countRows('t1')).resolves.toBe(2);
    await expect(
      setup.linkGroups('t1', [{ groupId: 'g1', groupType: TripGroupType.SINGLE }]),
    ).resolves.toBe(7);
    expect(datasource.linkGroups).toHaveBeenCalledWith(
      't1',
      [{ group_id: 'g1', group_type: 'SINGLE' }],
      undefined,
    );
    await expect(setup.unlinkRow('t1', 'r1', TripUnlinkScope.ALL)).resolves.toBe(true);
    await expect(setup.unlinkUserFromFamilyTrips('u1', 'f1')).resolves.toBe(1);
  });
});

describe('findPopularCategoryIds', () => {
  it('SHOULD pass the owner and the limit to the datasource', async () => {
    datasource.findPopularCategoryIds.mockResolvedValue(['food']);

    const params = { excludeTripId: 't1', limit: 8, owner: OwnerType.USER, ownerId: 'user-id' };

    await expect(setup.findPopularCategoryIds(params)).resolves.toEqual(['food']);
    expect(datasource.findPopularCategoryIds).toHaveBeenCalledWith(params);
  });
});
