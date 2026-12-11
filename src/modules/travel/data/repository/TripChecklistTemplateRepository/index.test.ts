import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { TripChecklistTemplateRepository } from './index';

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
      days_before: 7,
      group: 'MONEY',
      notes: null,
      per_traveler: false,
      position: 0,
      title: 'Bank',
    },
  ],
  name: 'Europe',
  name_key: 'europe',
  owner: 'USER',
  owner_id: 'u-1',
};
const entity = {
  id: 'tp-1',
  items: [{ daysBefore: 7, group: 'MONEY', notes: null, perTraveler: false, title: 'Bank' }],
  name: 'Europe',
  nameKey: 'europe',
  owner: 'USER',
  ownerId: 'u-1',
};
const owner = { owner: OwnerType.USER, ownerId: 'u-1' };

let setup: TripChecklistTemplateRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripChecklistTemplateRepository,
      { provide: 'ITripChecklistTemplateDatasource', useValue: spies },
    ],
  }).compile();

  setup = module.get(TripChecklistTemplateRepository);
});

describe('TripChecklistTemplateRepository', () => {
  it('SHOULD create with positions 0..n-1 AND map the entity', async () => {
    spies.create.mockResolvedValue(row);

    await expect(
      setup.create({
        createdBy: 'u-1',
        items: entity.items as never,
        name: 'Europe',
        nameKey: 'europe',
        ...owner,
      }),
    ).resolves.toEqual(entity);
    expect(spies.create.mock.calls[0][0].items.create[0]).toMatchObject({
      position: 0,
      title: 'Bank',
    });
  });
  it('SHOULD read by id AND by name key, null when missing', async () => {
    spies.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    spies.findByNameKey.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    await expect(setup.findById('tp-1')).resolves.toEqual(entity);
    await expect(setup.findById('x')).resolves.toBeNull();
    await expect(setup.findByNameKey(owner, 'europe')).resolves.toEqual(entity);
    await expect(setup.findByNameKey(owner, 'x')).resolves.toBeNull();
  });
  it('SHOULD count, delete AND list summaries', async () => {
    spies.countByOwner.mockResolvedValue(3);
    spies.deleteByOwner.mockResolvedValue(2);
    spies.listSummaries.mockResolvedValue([
      {
        id: 'tp-1',
        itemCount: 4,
        name: 'Europe',
        name_key: 'europe',
        owner: 'USER',
        owner_id: 'u-1',
      },
    ]);

    await expect(setup.countByOwner(owner)).resolves.toBe(3);
    await expect(setup.deleteByOwner(owner)).resolves.toBe(2);
    await setup.deleteById('tp-1');
    await expect(setup.listSummaries([owner])).resolves.toEqual([
      {
        id: 'tp-1',
        itemCount: 4,
        name: 'Europe',
        nameKey: 'europe',
        owner: 'USER',
        ownerId: 'u-1',
      },
    ]);
    expect(spies.deleteById).toHaveBeenCalledWith('tp-1');
  });
  it('SHOULD replace the name AND the whole item list', async () => {
    spies.replace.mockResolvedValue(row);

    await setup.replace('tp-1', { items: entity.items as never, name: 'B', nameKey: 'b' });
    await setup.replace('tp-1', {});

    expect(spies.replace.mock.calls[0][1]).toMatchObject({ name: 'B', name_key: 'b' });
    expect(spies.replace.mock.calls[0][1].items[0]).toMatchObject({ position: 0 });
    expect(spies.replace.mock.calls[1][1]).toEqual({});
  });
});
