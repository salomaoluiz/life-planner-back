import {
  accessibleOwners,
  tripInput,
  tripRepositorySpies,
  tripRow,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindTripRowsUseCase } from './index';

const repository = tripRepositorySpies();
const getProjections = { execute: jest.fn() };
const base = { accessibleOwners, actorUserId: 'user-1', today: '2027-03-05', trip: tripInput };
let setup: FindTripRowsUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  getProjections.execute.mockResolvedValue([]);
  setup = new FindTripRowsUseCase(repository as never, getProjections as never);
});

describe('FindTripRowsUseCase (spec 151 filter by booking)', () => {
  it('SHOULD keep only the items of a booking, or only the ones without booking with NONE', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ bookingId: 'book-1', id: 'a' }),
      tripRow({ bookingId: null, id: 'b' }),
    ]);

    const one = await setup.execute({ ...base, bookingId: 'book-1' });
    const none = await setup.execute({ ...base, bookingId: 'NONE' });
    const all = await setup.execute(base);

    expect(one.items.map((item) => item.id)).toEqual(['a']);
    expect(one.items[0]).toMatchObject({ bookingId: 'book-1' });
    expect(none.items.map((item) => item.id)).toEqual(['b']);
    expect(all.count).toBe(2);
  });
});

describe('FindTripRowsUseCase (spec 144 rules 16 to 19)', () => {
  it('SHOULD list the rows with the count, the totals AND the categories', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ accountName: 'Family account' }),
      tripRow({ categoryId: 'cat-2', categoryName: 'Hotel', id: 'row-2', value: 5000 }),
    ]);

    const result = await setup.execute(base);

    expect(result.count).toBe(2);
    expect(result.totals).toEqual([{ currency: 'BRL', planned: 0, spent: 6000 }]);
    expect(result.categories).toEqual([
      { color: '#112233', icon: 'cart', id: 'cat-1', name: 'Food' },
      { color: '#112233', icon: 'cart', id: 'cat-2', name: 'Hotel' },
    ]);
    expect(result.items[0]).toMatchObject({ canOpen: true, canRemove: true });
    expect(result.nextCursor).toBeNull();
  });

  it('SHOULD hide the account of another member personal row AND forbid removing it', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ accountName: 'Her card', owner: OwnerType.USER, ownerId: 'user-2' }),
    ]);

    const [item] = (await setup.execute(base)).items;

    expect(item).toMatchObject({
      canOpen: false,
      canRemove: false,
      payerUserId: 'user-2',
      personal: true,
    });
    expect(item).not.toHaveProperty('sourceName');
  });

  it('SHOULD forbid removing anything WHEN the family is archived', async () => {
    repository.findRows.mockResolvedValue([tripRow()]);

    const [item] = (
      await setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      })
    ).items;

    expect(item).toMatchObject({ canOpen: true, canRemove: false });
  });

  it('SHOULD list the recurrence projections up to the end of the trip AND add them to planned', async () => {
    repository.findRows.mockResolvedValue([tripRow()]);
    getProjections.execute.mockResolvedValue([
      {
        account: { icon: 'bank', id: 'a', name: 'Wallet' },
        category: { icon: 'bed', iconColor: '#445566', id: 'cat-9', name: 'Rent' },
        creditCard: null,
        currency: 'BRL',
        date: '2027-03-15',
        description: 'Locker',
        occurrenceNumber: 4,
        owner: OwnerType.FAMILY,
        ownerId: 'fam-1',
        recurrenceId: 'series-1',
        type: TransactionType.EXPENSE,
        value: 700,
      },
      { date: '2027-04-15', recurrenceId: 'series-1', type: TransactionType.EXPENSE, value: 700 },
      {
        date: '2027-03-16',
        recurrenceId: 'series-2',
        transferSide: 'OUT',
        type: TransactionType.EXPENSE,
        value: 100,
      },
    ]);

    const result = await setup.execute(base);

    expect(getProjections.execute).toHaveBeenCalledWith({
      accessibleOwners,
      filter: { tripId: 'trip-1' },
      from: '2027-03',
      to: '2027-03',
      today: '2027-03-05',
    });
    expect(result.count).toBe(2);
    expect(result.items[0]).toMatchObject({
      id: 'series-1:4',
      projected: true,
      sourceName: 'Wallet',
    });
    expect(result.totals).toEqual([{ currency: 'BRL', planned: 700, spent: 1000 }]);
    expect(result.categories.map((category) => category.id)).toContain('cat-9');
  });

  it('SHOULD NOT project WHEN the trip already ended AND cap the range at 12 months', async () => {
    repository.findRows.mockResolvedValue([]);

    await setup.execute({ ...base, today: '2027-05-01' });

    expect(getProjections.execute).not.toHaveBeenCalled();

    await setup.execute({
      ...base,
      today: '2026-12-10',
      trip: { ...tripInput, endDate: '2029-01-01' },
    });

    expect(getProjections.execute).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-12', to: '2027-11' }),
    );
  });

  it('SHOULD page the items AND resume from the cursor', async () => {
    repository.findRows.mockResolvedValue(
      Array.from({ length: 31 }, (_, index) =>
        tripRow({ date: `2027-03-${String(index + 1).padStart(2, '0')}`, id: `r${index}` }),
      ),
    );

    const first = await setup.execute(base);
    const second = await setup.execute({ ...base, cursor: first.nextCursor as string });

    expect(first.items).toHaveLength(30);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(tripRow({ systemKey: SystemCategoryKey.TRANSFER_OUT }).systemKey).toBe(
      SystemCategoryKey.TRANSFER_OUT,
    );
  });
});

describe('FindTripRowsUseCase approximate totals and estimated rows (spec 145 rules 21, 22)', () => {
  const local = {
    fxRate: '6.123400',
    fxRateSource: 'AWESOMEAPI' as const,
    originalAmount: 3850,
    originalCurrency: 'EUR',
  };

  it('SHOULD read the rates ONCE for the foreign rows AND convert them at the rate of each day', async () => {
    const resolveRates = jest
      .fn()
      .mockResolvedValue([{ currency: 'EUR', date: '2027-03-10', rate: '6' }]);
    repository.findRows.mockResolvedValue([
      tripRow({ value: 1000 }),
      tripRow({ currency: 'EUR', id: 'r2', value: 500 }),
      tripRow({ currency: 'EUR', id: 'r3', value: 700 }),
    ]);

    const result = await setup.execute({ ...base, resolveRates });

    expect(resolveRates).toHaveBeenCalledTimes(1);
    expect(resolveRates).toHaveBeenCalledWith([{ currency: 'EUR', date: '2027-03-10' }]);
    expect(result.approx).toEqual({
      approxBrl: 1000 + 3000 + 4200,
      approxMissing: 0,
      estimatedBrl: 0,
      estimatedCount: 0,
    });
  });

  it('SHOULD NOT read any rate WHEN every row is BRL AND count the foreign rows as missing without a resolver', async () => {
    const resolveRates = jest.fn();
    repository.findRows.mockResolvedValue([tripRow()]);

    expect((await setup.execute({ ...base, resolveRates })).approx.approxBrl).toBe(1000);
    expect(resolveRates).not.toHaveBeenCalled();

    repository.findRows.mockResolvedValue([tripRow({ currency: 'EUR' })]);

    expect((await setup.execute(base)).approx.approxMissing).toBe(1);
  });

  it('SHOULD carry the estimated flag and the original amount on the item AND filter with estimatedOnly', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ amountEstimated: true, id: 'est', local, value: 23575 }),
      tripRow({ id: 'plain', value: 1000 }),
    ]);

    const all = await setup.execute(base);
    const only = await setup.execute({ ...base, estimatedOnly: true });

    expect(all.items.find((item) => item.id === 'est')).toMatchObject({
      estimated: true,
      original: { amount: 3850, currency: 'EUR', fxRate: '6.123400' },
    });
    expect(only.items.map((item) => item.id)).toEqual(['est']);
    expect(only.count).toBe(1);
    expect(only.totals).toEqual(all.totals);
    expect(only.approx.estimatedCount).toBe(1);
  });

  it('SHOULD list only the items of the date AND keep the totals over every row', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ date: '2027-04-13', id: 'row-1', value: 1000 }),
      tripRow({ date: '2027-04-14', id: 'row-2', value: 500 }),
    ]);

    const result = await setup.execute({ ...base, date: '2027-04-14' });

    expect(result.items.map((item) => item.id)).toEqual(['row-2']);
    expect(result.count).toBe(1);
    expect(result.totals[0]).toMatchObject({ spent: 1500 });
  });

  it('SHOULD list only the items before, inside or after the trip dates (spec 148)', async () => {
    repository.findRows.mockResolvedValue([
      tripRow({ date: '2027-02-27', id: 'before' }),
      tripRow({ date: '2027-03-10', id: 'during' }),
      tripRow({ date: '2027-03-25', id: 'after' }),
    ]);

    async function ids(phase: 'AFTER' | 'BEFORE' | 'DURING') {
      return (await setup.execute({ ...base, phase })).items.map((item) => item.id);
    }

    await expect(ids('BEFORE')).resolves.toEqual(['before']);
    await expect(ids('DURING')).resolves.toEqual(['during']);
    await expect(ids('AFTER')).resolves.toEqual(['after']);
  });
});
