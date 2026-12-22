import { TripSavingsSourceKind } from '@travel/domain/enum';

import { TripSavingsGoalRepository } from './index';

const datasource = {
  clearTransfer: jest.fn(),
  delete: jest.fn(),
  findByOwners: jest.fn(),
  findByTripId: jest.fn(),
  findByTripIds: jest.fn(),
  previewMove: jest.fn(),
  save: jest.fn(),
  setTransfer: jest.fn(),
};
const repository = new TripSavingsGoalRepository(datasource as never);
const row = {
  created_at: new Date('2026-12-01T00:00:00Z'),
  deadline: new Date('2027-04-11T00:00:00Z'),
  follow_budget: true,
  id: 'g1',
  sources: [
    {
      account_id: 'acc-1',
      asset_id: null,
      cap_amount: 5000n,
      id: 's1',
      kind: 'ACCOUNT',
      position: 0,
    },
  ],
  target_amount: null,
  transfer_recurrence_id: null,
  trip_id: 't1',
  updated_at: new Date('2026-12-02T00:00:00Z'),
};
const entity = {
  createdAt: row.created_at,
  deadline: '2027-04-11',
  followBudget: true,
  id: 'g1',
  sources: [
    {
      accountId: 'acc-1',
      assetId: null,
      capAmount: 5000,
      id: 's1',
      kind: TripSavingsSourceKind.ACCOUNT,
      position: 0,
    },
  ],
  targetAmount: null,
  transferRecurrenceId: null,
  tripId: 't1',
  updatedAt: row.updated_at,
};

beforeEach(() => jest.resetAllMocks());

describe('TripSavingsGoalRepository', () => {
  it('SHOULD map a row to the entity (bigint to number, date to day)', async () => {
    datasource.findByTripId.mockResolvedValue(row);
    datasource.findByTripIds.mockResolvedValue([row]);

    await expect(repository.findByTripId('t1')).resolves.toEqual(entity);
    await expect(repository.findByTripIds(['t1'])).resolves.toEqual([entity]);

    datasource.findByTripId.mockResolvedValue(null);
    await expect(repository.findByTripId('t1')).resolves.toBeNull();
  });

  it('SHOULD map a save result', async () => {
    datasource.save.mockResolvedValue({ created: true, row, transferUnlinked: true });

    await expect(
      repository.save(
        't1',
        { deadline: '2027-04-11', followBudget: true, sources: [], targetAmount: null },
        'user-1',
      ),
    ).resolves.toEqual({ created: true, goal: entity, transferUnlinked: true });
  });

  it('SHOULD delegate delete, transfer link and the move preview', async () => {
    datasource.delete.mockResolvedValue(true);
    datasource.clearTransfer.mockResolvedValue(true);
    datasource.setTransfer.mockResolvedValue(true);
    datasource.previewMove.mockResolvedValue({ sourcesRemoved: 1, transferUnlinked: false });

    await expect(repository.delete('t1')).resolves.toBe(true);
    await expect(repository.clearTransfer('t1')).resolves.toBe(true);
    await expect(repository.setTransfer('t1', 'rec-1')).resolves.toBe(true);
    await expect(repository.previewMove('t1', 'fam-1')).resolves.toEqual({
      sourcesRemoved: 1,
      transferUnlinked: false,
    });
  });

  it('SHOULD read the goals of the owners that start after a day with snake_case owners (spec 168)', async () => {
    datasource.findByOwners.mockResolvedValue([row]);

    await expect(
      repository.findByOwners([{ owner: 'USER' as never, ownerId: 'u1' }], '2026-12-03'),
    ).resolves.toEqual([entity]);
    expect(datasource.findByOwners).toHaveBeenCalledWith(
      [{ owner: 'USER', owner_id: 'u1' }],
      new Date('2026-12-03T00:00:00.000Z'),
    );
  });
});
