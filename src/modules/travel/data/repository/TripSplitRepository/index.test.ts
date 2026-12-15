import { Test } from '@nestjs/testing';

import { TripShareTargetKind } from '@travel/domain/enum';

import { TripSplitRepository } from './index';

const datasource = {
  countGuestExpenses: jest.fn(),
  createGuestExpense: jest.fn(),
  deleteGuestExpense: jest.fn(),
  findGroups: jest.fn(),
  findGuestExpense: jest.fn(),
  findSettings: jest.fn(),
  findShares: jest.fn(),
  findUsage: jest.fn(),
  listGuestExpenses: jest.fn(),
  pruneShares: jest.fn(),
  redistribute: jest.fn(),
  replaceGroups: jest.fn(),
  saveSettings: jest.fn(),
  updateGuestExpense: jest.fn(),
  writeShares: jest.fn(),
};
const guestRow = {
  amount: BigInt(190000),
  amount_brl: BigInt(10500),
  category_id: null,
  currency: 'CLP',
  date: new Date('2027-03-14T00:00:00Z'),
  description: 'Tour',
  fx_rate: { toString: () => '0.05526' },
  fx_rate_source: 'AWESOMEAPI',
  id: 'g-1',
  notes: null,
  paid_by_traveler_id: 't9',
  trip_id: 'trip-1',
};
const input = {
  amount: 190000,
  amountBrl: 10500,
  categoryId: null,
  currency: 'CLP',
  date: '2027-03-14',
  description: 'Tour',
  fxRate: '0.05526',
  fxRateSource: 'AWESOMEAPI',
  notes: null,
  paidByTravelerId: 't9',
};
const people = [{ amount: null, travelerId: 't1', weight: null }];

let setup: TripSplitRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripSplitRepository, { provide: 'ITripSplitDatasource', useValue: datasource }],
  }).compile();

  setup = module.get(TripSplitRepository);
});

describe('TripSplitRepository', () => {
  it('SHOULD map a guest expense row to the entity AND pass the day as a date', async () => {
    datasource.createGuestExpense.mockResolvedValue(guestRow);

    const result = await setup.createGuestExpense(
      'trip-1',
      input,
      { mode: 'EQUAL' as never, people },
      'u',
    );

    expect(result).toEqual({
      amount: 190000,
      amountBrl: 10500,
      categoryId: null,
      currency: 'CLP',
      date: '2027-03-14',
      description: 'Tour',
      fxRate: '0.05526',
      fxRateSource: 'AWESOMEAPI',
      id: 'g-1',
      notes: null,
      paidByTravelerId: 't9',
      tripId: 'trip-1',
    });
    expect(datasource.createGuestExpense.mock.calls[0][1].date).toEqual(
      new Date('2027-03-14T00:00:00.000Z'),
    );
  });

  it('SHOULD map shares with their target column AND people', async () => {
    datasource.findShares.mockResolvedValue([
      {
        guest_expense_id: null,
        id: 's1',
        installment_plan_id: 'plan-1',
        mode: 'WEIGHTS',
        people: [{ amount: null, traveler_id: 't1', weight: { toString: () => '0.5' } }],
        recurrence_id: null,
        split_id: null,
        state: 'SHARED',
        target_kind: 'INSTALLMENT_PLAN',
        transaction_id: null,
        trip_id: 'trip-1',
      },
    ]);

    await expect(setup.findShares('trip-1')).resolves.toEqual([
      {
        id: 's1',
        mode: 'WEIGHTS',
        people: [{ amount: null, travelerId: 't1', weight: 0.5 }],
        state: 'SHARED',
        target: { id: 'plan-1', kind: TripShareTargetKind.INSTALLMENT_PLAN },
        tripId: 'trip-1',
      },
    ]);
  });

  it('SHOULD map the groups AND the settings', async () => {
    datasource.findGroups.mockResolvedValue([
      { id: 'g', name: 'Ana e Pedro', position: 0, travelers: [{ id: 'a' }, { id: 'p' }] },
    ]);
    datasource.findSettings.mockResolvedValue({ default_rule: 'NONE', enabled: true });

    await expect(setup.findGroups('t')).resolves.toEqual([
      { id: 'g', name: 'Ana e Pedro', position: 0, travelerIds: ['a', 'p'] },
    ]);
    await expect(setup.findSettings('t')).resolves.toEqual({ defaultRule: 'NONE', enabled: true });

    datasource.findSettings.mockResolvedValue(null);
    await expect(setup.findSettings('t')).resolves.toBeNull();
  });

  it('SHOULD delegate the writes AND the reads', async () => {
    datasource.writeShares.mockResolvedValue([]);
    datasource.updateGuestExpense.mockResolvedValue(guestRow);
    datasource.findGuestExpense.mockResolvedValue(guestRow);
    datasource.findGuestExpense.mockResolvedValueOnce(null);
    datasource.listGuestExpenses.mockResolvedValue([guestRow]);

    await setup.writeShares('t', { deletes: [], upserts: [] }, 'u');
    await setup.updateGuestExpense('g-1', input, null, 'u');
    await setup.updateGuestExpense('g-1', input, { mode: 'EQUAL' as never, people }, 'u');
    await expect(setup.findGuestExpense('x')).resolves.toBeNull();
    await expect(setup.findGuestExpense('g-1')).resolves.toEqual(
      expect.objectContaining({ id: 'g-1' }),
    );
    await expect(setup.listGuestExpenses('t')).resolves.toHaveLength(1);
    await setup.saveSettings('t', { defaultRule: 'EQUAL_ALL' as never, enabled: true }, 'u');
    await setup.replaceGroups('t', []);
    await setup.pruneShares('t', []);
    await setup.redistribute('t', ['a']);
    await setup.countGuestExpenses('t');
    await setup.deleteGuestExpense('g-1');
    await setup.findUsage('t', ['a']);

    expect(datasource.saveSettings).toHaveBeenCalledWith('t', true, 'EQUAL_ALL', 'u');
    expect(datasource.redistribute).toHaveBeenCalledWith('t', ['a']);
  });
});
