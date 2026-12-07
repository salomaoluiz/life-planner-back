import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { TripPlaceCategoryRepository } from './index';

const spies = {
  countByOwner: jest.fn(),
  create: jest.fn(),
  deleteById: jest.fn(),
  deleteByOwner: jest.fn(),
  findById: jest.fn(),
  findByIds: jest.fn(),
  findByNameKey: jest.fn(),
  findBySuggestionKey: jest.fn(),
  listWithCounts: jest.fn(),
  update: jest.fn(),
};
const row = {
  archived_at: null,
  color: '#E8590C',
  icon: 'food',
  id: 'c-1',
  name: 'Food',
  name_key: 'food',
  owner: 'USER',
  owner_id: 'u-1',
  suggestion_key: 'FOOD',
};
const entity = {
  archived: false,
  color: '#E8590C',
  icon: 'food',
  id: 'c-1',
  name: 'Food',
  nameKey: 'food',
  owner: 'USER',
  ownerId: 'u-1',
  suggestionKey: 'FOOD',
};
const owner = { owner: OwnerType.USER, ownerId: 'u-1' };

let setup: TripPlaceCategoryRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      TripPlaceCategoryRepository,
      { provide: 'ITripPlaceCategoryDatasource', useValue: spies },
    ],
  }).compile();

  setup = module.get(TripPlaceCategoryRepository);
});

describe('TripPlaceCategoryRepository', () => {
  it('SHOULD map rows to entities on every read', async () => {
    spies.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    spies.findByIds.mockResolvedValue([row]);
    spies.findByNameKey.mockResolvedValue(row);
    spies.findBySuggestionKey.mockResolvedValue(null);
    spies.listWithCounts.mockResolvedValue([{ ...row, archived_at: new Date(), placeCount: 2 }]);

    await expect(setup.findById('c-1')).resolves.toEqual(entity);
    await expect(setup.findById('x')).resolves.toBeNull();
    await expect(setup.findByIds(['c-1'])).resolves.toEqual([entity]);
    await expect(setup.findByNameKey(owner, 'food')).resolves.toEqual(entity);
    await expect(setup.findBySuggestionKey(owner, 'FOOD')).resolves.toBeNull();
    await expect(setup.listWithCounts([owner])).resolves.toEqual([
      { ...entity, archived: true, placeCount: 2 },
    ]);
  });

  it('SHOULD create the row AND fail when the datasource returns none', async () => {
    spies.create.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const category = {
      color: '#E8590C',
      icon: 'food',
      name: 'Food',
      nameKey: 'food',
      ...owner,
      suggestionKey: 'FOOD',
    };

    await expect(setup.create(category)).resolves.toEqual(entity);
    expect(spies.create).toHaveBeenCalledWith({
      color: '#E8590C',
      icon: 'food',
      name: 'Food',
      name_key: 'food',
      owner: 'USER',
      owner_id: 'u-1',
      suggestion_key: 'FOOD',
    });
    await expect(setup.create(category)).rejects.toThrow('could not be created');
  });

  it('SHOULD translate the changes of an update (archive sets a date, reactivate clears it)', async () => {
    spies.update.mockResolvedValue(row);

    await setup.update('c-1', { archived: true, color: '#000000', name: 'N', nameKey: 'n' });
    expect(spies.update).toHaveBeenLastCalledWith('c-1', {
      archived_at: expect.any(Date),
      color: '#000000',
      name: 'N',
      name_key: 'n',
    });
    await setup.update('c-1', { archived: false, icon: 'beach' });
    expect(spies.update).toHaveBeenLastCalledWith('c-1', { archived_at: null, icon: 'beach' });
  });

  it('SHOULD count, delete AND purge through the datasource', async () => {
    spies.countByOwner.mockResolvedValue(3);
    spies.deleteByOwner.mockResolvedValue(2);

    await expect(setup.countByOwner(owner)).resolves.toBe(3);
    await setup.deleteById('c-1');
    expect(spies.deleteById).toHaveBeenCalledWith('c-1');
    await expect(setup.deleteByOwner(owner)).resolves.toBe(2);
    expect(spies.deleteByOwner).toHaveBeenCalledWith('USER', 'u-1');
  });
});
