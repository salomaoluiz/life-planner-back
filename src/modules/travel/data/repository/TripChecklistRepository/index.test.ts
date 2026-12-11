import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripChecklistRepository } from './index';

const spies = {
  countByTrip: jest.fn(),
  countsForTrips: jest.fn(),
  createMany: jest.fn(),
  deleteById: jest.fn(),
  findById: jest.fn(),
  listByTrip: jest.fn(),
  lockTrip: jest.fn(),
  setDone: jest.fn(),
  update: jest.fn(),
};
const row = {
  created_at: new Date('2026-12-01T00:00:00Z'),
  created_by: 'u-1',
  days_before: 30,
  done_at: null,
  done_by: null,
  group: 'DOCUMENTS',
  id: 'i-1',
  notes: null,
  title: 'Passport',
  title_key: 'passport',
  traveler_id: null,
  trip_id: 't-1',
  updated_at: new Date(),
};
const entity = {
  createdAt: row.created_at,
  createdBy: 'u-1',
  daysBefore: 30,
  doneAt: null,
  doneBy: null,
  group: 'DOCUMENTS',
  id: 'i-1',
  notes: null,
  title: 'Passport',
  titleKey: 'passport',
  travelerId: null,
  tripId: 't-1',
};
const runInTransaction = jest.fn(async (work: () => Promise<unknown>) => work());

let setup: TripChecklistRepository;

beforeEach(async () => {
  jest.resetAllMocks();
  runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());

  const module = await Test.createTestingModule({
    providers: [
      TripChecklistRepository,
      { provide: 'ITripChecklistDatasource', useValue: spies },
      { provide: Database, useValue: { runInTransaction } },
    ],
  }).compile();

  setup = module.get(TripChecklistRepository);
});

describe('TripChecklistRepository', () => {
  it('SHOULD map rows to entities on read, list, tick AND update', async () => {
    spies.findById.mockResolvedValue(row);
    spies.listByTrip.mockResolvedValue([row]);
    spies.setDone.mockResolvedValue(row);
    spies.update.mockResolvedValue(row);

    await expect(setup.findById('i-1')).resolves.toEqual(entity);
    await expect(setup.listByTrip('t-1')).resolves.toEqual([entity]);
    await expect(setup.setDone('i-1', 'u-1')).resolves.toEqual(entity);
    await expect(
      setup.update('i-1', {
        daysBefore: null,
        group: 'HOME' as never,
        notes: 'n',
        title: 'x',
        titleKey: 'x',
        travelerId: 't',
      }),
    ).resolves.toEqual(entity);
    expect(spies.update).toHaveBeenCalledWith('i-1', {
      days_before: null,
      group: 'HOME',
      notes: 'n',
      title: 'x',
      title_key: 'x',
      traveler_id: 't',
    });
  });
  it('SHOULD return null for a missing item AND count items', async () => {
    spies.findById.mockResolvedValue(null);
    spies.countByTrip.mockResolvedValue(7);

    await expect(setup.findById('x')).resolves.toBeNull();
    await expect(setup.countByTrip('t-1')).resolves.toBe(7);
  });
  it('SHOULD create many items in one call AND write nothing for an empty batch', async () => {
    spies.createMany.mockResolvedValue([row]);

    await expect(
      setup.createMany(
        't-1',
        [
          {
            daysBefore: 30,
            group: 'DOCUMENTS',
            notes: null,
            title: 'Passport',
            titleKey: 'passport',
            travelerId: null,
          } as never,
        ],
        'u-1',
      ),
    ).resolves.toEqual([entity]);
    await expect(setup.createMany('t-1', [], 'u-1')).resolves.toEqual([]);
    expect(spies.createMany).toHaveBeenCalledTimes(1);
    expect(spies.createMany.mock.calls[0][0][0]).toMatchObject({
      created_by: 'u-1',
      trip_id: 't-1',
    });
  });
  it('SHOULD turn the grouped counts into a map by trip', async () => {
    spies.countsForTrips.mockResolvedValue([
      { done: 5, late: 2, nextDue: '2026-12-12', total: 12, tripId: 't-1' },
    ]);

    const counts = await setup.countsForTrips(['t-1'], '2026-12-08');

    expect(counts.get('t-1')).toEqual({ done: 5, late: 2, nextDue: '2026-12-12', total: 12 });
  });
  it('SHOULD delete AND run the work inside a transaction holding the trip lock', async () => {
    await setup.deleteById('i-1');
    await expect(setup.withTripLock('t-1', async () => 'ok')).resolves.toBe('ok');

    expect(spies.deleteById).toHaveBeenCalledWith('i-1');
    expect(spies.lockTrip).toHaveBeenCalledWith('t-1');
  });
});
