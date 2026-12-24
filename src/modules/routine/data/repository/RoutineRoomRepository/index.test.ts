import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineRoomRepository } from './index';

const datasource = {
  countByOwner: jest.fn(),
  countTasksUsing: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  deleteByOwner: jest.fn(),
  existsName: jest.fn(),
  findById: jest.fn(),
  findByOwner: jest.fn(),
  findSeed: jest.fn(),
  list: jest.fn(),
  reorder: jest.fn(),
  seed: jest.fn(),
  update: jest.fn(),
};
const at = new Date('2026-12-24T10:00:00.000Z');
const row = {
  color: '#C2410C',
  created_at: at,
  icon: 'silverware-fork-knife',
  id: 'room-1',
  name: 'Cozinha',
  owner: 'USER',
  owner_id: 'u1',
  position: 0,
  updated_at: at,
};
const entity = {
  color: '#C2410C',
  createdAt: at,
  icon: 'silverware-fork-knife',
  id: 'room-1',
  name: 'Cozinha',
  owner: 'USER',
  ownerId: 'u1',
  position: 0,
  updatedAt: at,
};

async function setup(): Promise<RoutineRoomRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineRoomRepository, { provide: 'IRoutineRoomDatasource', useValue: datasource }],
  }).compile();

  return module.get(RoutineRoomRepository);
}

describe('RoutineRoomRepository', () => {
  it('SHOULD map the list rows to views with the task count', async () => {
    const repository = await setup();

    datasource.list.mockResolvedValue([{ ...row, _count: { tasks: 3 } }]);

    await expect(repository.list(OwnerType.USER, 'u1')).resolves.toEqual([
      { ...entity, taskCount: 3 },
    ]);
  });

  it('SHOULD map the seed rows the same way', async () => {
    const repository = await setup();

    datasource.seed.mockResolvedValue([{ ...row, _count: { tasks: 0 } }]);

    await expect(
      repository.seed(OwnerType.USER, 'u1', [{ color: '#C2410C', icon: 'x', name: 'Cozinha' }]),
    ).resolves.toEqual([{ ...entity, taskCount: 0 }]);
  });

  it('SHOULD find the rooms of an owner whose name key matches one of the names', async () => {
    const repository = await setup();

    datasource.findByOwner.mockResolvedValue([row, { ...row, id: 'room-2', name: 'Office' }]);

    await expect(repository.findByNames(OwnerType.USER, 'u1', ['cozinha '])).resolves.toEqual([
      entity,
    ]);
    expect(datasource.findByOwner).toHaveBeenCalledTimes(1);
  });

  it('SHOULD map single rows AND pass the writes through', async () => {
    const repository = await setup();

    datasource.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    datasource.create.mockResolvedValue(row);
    datasource.update.mockResolvedValue(row);
    datasource.countByOwner.mockResolvedValue(7);
    datasource.countTasksUsing.mockResolvedValue(2);
    datasource.existsName.mockResolvedValue(true);
    datasource.findSeed.mockResolvedValue(at);
    datasource.deleteByOwner.mockResolvedValue(7);

    await expect(repository.findById('room-1')).resolves.toEqual(entity);
    await expect(repository.findById('x')).resolves.toBeNull();
    await expect(
      repository.create({
        color: '#C2410C',
        icon: 'x',
        name: 'Cozinha',
        owner: OwnerType.USER,
        ownerId: 'u1',
        position: 0,
      }),
    ).resolves.toEqual(entity);
    await expect(repository.update('room-1', { name: 'Cozinha' })).resolves.toEqual(entity);
    await expect(repository.countByOwner(OwnerType.USER, 'u1')).resolves.toBe(7);
    await expect(repository.countTasksUsing('room-1')).resolves.toBe(2);
    await expect(repository.existsName(OwnerType.USER, 'u1', 'a')).resolves.toBe(true);
    await expect(repository.findSeed(OwnerType.USER, 'u1')).resolves.toBe(at);
    await expect(repository.deleteByOwner(OwnerType.USER, 'u1')).resolves.toBe(7);
    await repository.delete('room-1');
    await repository.reorder(OwnerType.USER, 'u1', ['room-1']);

    expect(datasource.delete).toHaveBeenCalledWith('room-1');
    expect(datasource.reorder).toHaveBeenCalledWith(OwnerType.USER, 'u1', ['room-1']);
  });
});
