import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { TripPackingTemplateRepository } from './index';

const spies = {
  countByOwner: jest.fn(),
  create: jest.fn(),
  deleteById: jest.fn(),
  deleteByOwner: jest.fn(),
  findById: jest.fn(),
  findByNameKey: jest.fn(),
  listSummaries: jest.fn(),
  replace: jest.fn(),
};
const row = {
  id: 'tp-1',
  items: [
    {
      category: 'Clothes',
      name: 'Socks',
      notes: null,
      per_traveler: true,
      position: 0,
      quantity: 1,
      quantity_max: 7,
      quantity_mode: 'PER_DAY',
    },
  ],
  name: 'My bag',
  name_key: 'my bag',
  owner: 'USER',
  owner_id: 'u-1',
};
const entity = {
  id: 'tp-1',
  items: [
    {
      category: 'Clothes',
      name: 'Socks',
      notes: null,
      perTraveler: true,
      quantity: 1,
      quantityMax: 7,
      quantityMode: 'PER_DAY',
    },
  ],
  name: 'My bag',
  nameKey: 'my bag',
  owner: 'USER',
  ownerId: 'u-1',
};
const owner = { owner: OwnerType.USER, ownerId: 'u-1' };

let setup: TripPackingTemplateRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripPackingTemplateRepository,
      { provide: 'ITripPackingTemplateDatasource', useValue: spies },
    ],
  }).compile();

  setup = module.get(TripPackingTemplateRepository);
});

describe('TripPackingTemplateRepository', () => {
  it('SHOULD create with positions 0..n-1 AND map the entity', async () => {
    spies.create.mockResolvedValue(row);

    await expect(
      setup.create({
        createdBy: 'u-1',
        items: entity.items as never,
        name: 'My bag',
        nameKey: 'my bag',
        ...owner,
      }),
    ).resolves.toEqual(entity);
    expect(spies.create.mock.calls[0][0].items.create[0]).toMatchObject({
      name: 'Socks',
      position: 0,
      quantity_max: 7,
    });
  });
  it('SHOULD read by id AND by name key, null when missing', async () => {
    spies.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    spies.findByNameKey.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    await expect(setup.findById('tp-1')).resolves.toEqual(entity);
    await expect(setup.findById('x')).resolves.toBeNull();
    await expect(setup.findByNameKey(owner, 'my bag')).resolves.toEqual(entity);
    await expect(setup.findByNameKey(owner, 'x')).resolves.toBeNull();
    expect(spies.findByNameKey).toHaveBeenCalledWith('USER', 'u-1', 'my bag');
  });
  it('SHOULD count, list summaries AND delete', async () => {
    spies.countByOwner.mockResolvedValue(2);
    spies.deleteByOwner.mockResolvedValue(4);
    spies.listSummaries.mockResolvedValue([
      {
        categoryCount: 2,
        id: 'tp-1',
        itemCount: 3,
        name: 'A',
        name_key: 'a',
        owner: 'USER',
        owner_id: 'u-1',
      },
    ]);

    await expect(setup.countByOwner(owner)).resolves.toBe(2);
    await expect(setup.deleteByOwner(owner)).resolves.toBe(4);
    await expect(setup.listSummaries([owner])).resolves.toEqual([
      {
        categoryCount: 2,
        id: 'tp-1',
        itemCount: 3,
        name: 'A',
        nameKey: 'a',
        owner: 'USER',
        ownerId: 'u-1',
      },
    ]);
    await setup.deleteById('tp-1');
    expect(spies.deleteById).toHaveBeenCalledWith('tp-1');
  });
  it('SHOULD replace only the sent fields', async () => {
    spies.replace.mockResolvedValue(row);

    await setup.replace('tp-1', { items: entity.items as never, name: 'B', nameKey: 'b' });
    await setup.replace('tp-1', {});

    expect(spies.replace.mock.calls[0][1]).toMatchObject({ name: 'B', name_key: 'b' });
    expect(spies.replace.mock.calls[0][1].items[0]).toMatchObject({ position: 0 });
    expect(spies.replace.mock.calls[1][1]).toEqual({});
  });
});
