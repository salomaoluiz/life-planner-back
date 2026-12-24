import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { RoutineNoticeDatasource } from './index';

const spies = {
  createMany: jest.fn(),
  deleteMany: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
};
let datasource: RoutineNoticeDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineNoticeDatasource,
      { provide: Database, useValue: { client: { routineNoticeMute: spies } } },
    ],
  }).compile();

  datasource = module.get(RoutineNoticeDatasource);
});

describe('RoutineNoticeDatasource', () => {
  it('SHOULD insert with skipDuplicates (ON CONFLICT DO NOTHING)', async () => {
    await datasource.create('r1', 'u1');

    expect(spies.createMany).toHaveBeenCalledWith({
      data: [{ routine_id: 'r1', user_id: 'u1' }],
      skipDuplicates: true,
    });
  });

  it('SHOULD delete with deleteMany', async () => {
    await datasource.delete('r1', 'u1');

    expect(spies.deleteMany).toHaveBeenCalledWith({ where: { routine_id: 'r1', user_id: 'u1' } });
  });

  it('SHOULD tell whether the mute exists', async () => {
    spies.findUnique.mockResolvedValueOnce({ routine_id: 'r1' }).mockResolvedValueOnce(null);

    await expect(datasource.exists('r1', 'u1')).resolves.toBe(true);
    await expect(datasource.exists('r1', 'u2')).resolves.toBe(false);
    expect(spies.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { routine_id_user_id: { routine_id: 'r1', user_id: 'u1' } },
      }),
    );
  });

  it('SHOULD read the mutes of many routines in ONE query and none without ids', async () => {
    spies.findMany.mockResolvedValue([{ routine_id: 'r1', user_id: 'u1' }]);

    await expect(datasource.findByRoutines(['r1', 'r2'])).resolves.toEqual([
      { routine_id: 'r1', user_id: 'u1' },
    ]);
    await expect(datasource.findByRoutines([])).resolves.toEqual([]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { routine_id: { in: ['r1', 'r2'] } } }),
    );
  });

  it('SHOULD read the routines a user muted', async () => {
    spies.findMany.mockResolvedValue([{ routine_id: 'r1' }]);

    await expect(datasource.findByUser('u1')).resolves.toEqual([{ routine_id: 'r1' }]);
    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id: 'u1' } }),
    );
  });
});
