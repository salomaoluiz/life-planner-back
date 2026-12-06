import { TripBudgetRepository } from './index';

const datasource = {
  delete: jest.fn(),
  findByTripId: jest.fn(),
  findByTripIds: jest.fn(),
  save: jest.fn(),
};
const row = {
  lines: [{ amount: BigInt(1200), category_id: 'cat-1', id: 'l1', in_daily: false, position: 0 }],
  other_amount: BigInt(300),
  other_in_daily: false,
  trip_id: 't1',
  updated_at: new Date('2027-04-14T12:00:00Z'),
};
const entity = {
  lines: [{ amount: 1200, categoryId: 'cat-1', id: 'l1', inDaily: false, position: 0 }],
  otherAmount: 300,
  otherInDaily: false,
  tripId: 't1',
  updatedAt: new Date('2027-04-14T12:00:00Z'),
};
const setup = new TripBudgetRepository(datasource);

beforeEach(() => jest.resetAllMocks());

describe('TripBudgetRepository', () => {
  it('SHOULD map the row to an entity with numbers, or null when there is none', async () => {
    datasource.findByTripId.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    await expect(setup.findByTripId('t1')).resolves.toEqual(entity);
    await expect(setup.findByTripId('t1')).resolves.toBeNull();
  });

  it('SHOULD map the saved budget AND keep a null Others amount', async () => {
    datasource.save.mockResolvedValue({ created: true, row: { ...row, other_amount: null } });

    const result = await setup.save('t1', { lines: [], otherAmount: null, otherInDaily: true });

    expect(result).toEqual({ budget: { ...entity, otherAmount: null }, created: true });
  });

  it('SHOULD map the budgets of several trips (spec 148)', async () => {
    datasource.findByTripIds.mockResolvedValue([row]);

    await expect(setup.findByTripIds(['t1'])).resolves.toEqual([entity]);
  });

  it('SHOULD delete through the datasource', async () => {
    datasource.delete.mockResolvedValue(true);

    await expect(setup.delete('t1')).resolves.toBe(true);
  });
});
