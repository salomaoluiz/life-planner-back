import { Test } from '@nestjs/testing';

import { OwnerType } from '@db/client';
import { Database } from '@shared/infra/db/Database';

import { TripChecklistTemplateDatasource } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  deleteMany: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const client = { tripChecklistTemplate: spies };

let setup: TripChecklistTemplateDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripChecklistTemplateDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripChecklistTemplateDatasource);
});

describe('TripChecklistTemplateDatasource', () => {
  it('SHOULD count, create, read AND delete templates of an owner', async () => {
    spies.count.mockResolvedValue(2);
    spies.create.mockResolvedValue({ id: 'tp-1' });
    spies.findUnique.mockResolvedValue({ id: 'tp-1' });
    spies.findFirst.mockResolvedValue({ id: 'tp-1' });
    spies.deleteMany.mockResolvedValue({ count: 4 });

    await expect(setup.countByOwner(OwnerType.USER, 'u-1')).resolves.toBe(2);
    await expect(setup.create({ name: 'x' } as never)).resolves.toEqual({ id: 'tp-1' });
    await expect(setup.findById('tp-1')).resolves.toEqual({ id: 'tp-1' });
    await expect(setup.findByNameKey(OwnerType.USER, 'u-1', 'x')).resolves.toEqual({ id: 'tp-1' });
    await expect(setup.deleteByOwner(OwnerType.USER, 'u-1')).resolves.toBe(4);
    await setup.deleteById('tp-1');

    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'tp-1' } });
  });
  it('SHOULD list summaries with the item count in one read', async () => {
    spies.findMany.mockResolvedValue([
      {
        _count: { items: 3 },
        id: 'tp-1',
        name: 'A',
        name_key: 'a',
        owner: 'USER',
        owner_id: 'u-1',
      },
    ]);

    await expect(setup.listSummaries([{ owner: OwnerType.USER, ownerId: 'u-1' }])).resolves.toEqual(
      [{ id: 'tp-1', itemCount: 3, name: 'A', name_key: 'a', owner: 'USER', owner_id: 'u-1' }],
    );
    await expect(setup.listSummaries([])).resolves.toEqual([]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
  });
  it('SHOULD replace the name and the whole item list in one update', async () => {
    spies.update.mockResolvedValue({ id: 'tp-1' });

    await setup.replace('tp-1', { items: [{ position: 0 } as never], name: 'B', name_key: 'b' });
    await setup.replace('tp-1', {});

    expect(spies.update.mock.calls[0][0].data).toEqual({
      items: { create: [{ position: 0 }], deleteMany: {} },
      name: 'B',
      name_key: 'b',
    });
    expect(spies.update.mock.calls[1][0].data).toEqual({});
  });
});
