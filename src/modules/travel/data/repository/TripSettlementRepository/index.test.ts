import { Test } from '@nestjs/testing';

import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

import { TripSettlementRepository } from './index';

const datasource = {
  count: jest.fn(),
  countByTravelers: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  find: jest.fn(),
  findAll: jest.fn(),
  findByTransaction: jest.fn(),
  list: jest.fn(),
  update: jest.fn(),
};
const row = {
  amount: BigInt(50000),
  amount_brl: BigInt(50000),
  created_by: 'user-1',
  currency: 'BRL',
  date: new Date('2027-03-22T00:00:00.000Z'),
  finance_mode: 'CREATE',
  from_household: false,
  from_traveler_ids: ['t2'],
  fx_rate: null,
  fx_rate_source: null,
  id: 's-1',
  kind: 'PAYMENT',
  linked_previous_category_id: null,
  note: null,
  to_household: true,
  to_traveler_ids: ['t1'],
  transaction_id: 'row-1',
  trip_id: 'trip-1',
};
const input = {
  amount: 50000,
  amountBrl: 50000,
  currency: 'BRL',
  date: '2027-03-22',
  financeMode: TripSettlementFinanceMode.CREATE,
  from: { household: false, travelerIds: ['t2'] },
  fxRate: null,
  fxRateSource: null,
  kind: TripSettlementKind.PAYMENT,
  linkedPreviousCategoryId: null,
  note: null,
  to: { household: true, travelerIds: ['t1'] },
  transactionId: 'row-1',
};

let setup: TripSettlementRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripSettlementRepository,
      { provide: 'ITripSettlementDatasource', useValue: datasource },
    ],
  }).compile();

  setup = module.get(TripSettlementRepository);
});

describe('TripSettlementRepository', () => {
  it('SHOULD map a row to the entity', async () => {
    datasource.find.mockResolvedValue(row);

    await expect(setup.find('s-1')).resolves.toEqual({
      ...input,
      createdBy: 'user-1',
      id: 's-1',
      tripId: 'trip-1',
    });
  });

  it('SHOULD answer null for an unknown id AND an unknown row', async () => {
    datasource.find.mockResolvedValue(null);
    datasource.findByTransaction.mockResolvedValue(null);

    await expect(setup.find('x')).resolves.toBeNull();
    await expect(setup.findByTransaction('x')).resolves.toBeNull();
  });

  it('SHOULD read a CREATE settlement whose row was purged as NONE', async () => {
    datasource.find.mockResolvedValue({ ...row, transaction_id: null });

    await expect(setup.find('s-1')).resolves.toMatchObject({
      financeMode: TripSettlementFinanceMode.NONE,
    });
  });

  it('SHOULD keep the rate of a foreign settlement as text', async () => {
    datasource.find.mockResolvedValue({
      ...row,
      currency: 'USD',
      fx_rate: '5.1',
      fx_rate_source: 'MANUAL',
    });

    await expect(setup.find('s-1')).resolves.toMatchObject({
      fxRate: '5.1',
      fxRateSource: 'MANUAL',
    });
  });

  it('SHOULD write the entity as columns on create AND update', async () => {
    datasource.create.mockResolvedValue(row);
    datasource.update.mockResolvedValue(row);

    await setup.create('trip-1', input, 'user-1');
    await setup.update('s-1', input, 'user-2');

    const data = expect.objectContaining({
      amount: 50000,
      amount_brl: 50000,
      date: new Date('2027-03-22T00:00:00.000Z'),
      finance_mode: 'CREATE',
      from_household: false,
      from_traveler_ids: ['t2'],
      to_household: true,
      transaction_id: 'row-1',
    });

    expect(datasource.create).toHaveBeenCalledWith('trip-1', data, 'user-1');
    expect(datasource.update).toHaveBeenCalledWith('s-1', data, 'user-2');
  });

  it('SHOULD delegate count, delete, list, findAll and the traveler counts', async () => {
    datasource.count.mockResolvedValue(2);
    datasource.delete.mockResolvedValue(true);
    datasource.findAll.mockResolvedValue([row]);
    datasource.list.mockResolvedValue([row]);
    datasource.countByTravelers.mockResolvedValue(new Map([['t1', 1]]));
    datasource.findByTransaction.mockResolvedValue(row);

    await expect(setup.count('trip-1')).resolves.toBe(2);
    await expect(setup.delete('s-1')).resolves.toBe(true);
    await expect(setup.findAll('trip-1')).resolves.toHaveLength(1);
    await expect(setup.list('trip-1', { limit: 5 })).resolves.toHaveLength(1);
    await expect(setup.countByTravelers('trip-1', ['t1'])).resolves.toEqual(new Map([['t1', 1]]));
    await expect(setup.findByTransaction('row-1')).resolves.toMatchObject({ id: 's-1' });
  });
});
