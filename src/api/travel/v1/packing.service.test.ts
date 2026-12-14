import { Test } from '@nestjs/testing';

import { PackingService } from '@api/travel/v1/packing.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyPackingTemplatesUseCase } from '@travel/application/use-case/ApplyPackingTemplatesUseCase';
import { ClearPackingItemPackedUseCase } from '@travel/application/use-case/ClearPackingItemPackedUseCase';
import { CreatePackingItemsUseCase } from '@travel/application/use-case/CreatePackingItemsUseCase';
import { CreatePackingTemplateUseCase } from '@travel/application/use-case/CreatePackingTemplateUseCase';
import { DeletePackingItemUseCase } from '@travel/application/use-case/DeletePackingItemUseCase';
import { DeletePackingTemplateUseCase } from '@travel/application/use-case/DeletePackingTemplateUseCase';
import { GetPackingTemplateUseCase } from '@travel/application/use-case/GetPackingTemplateUseCase';
import { GetTripPackingUseCase } from '@travel/application/use-case/GetTripPackingUseCase';
import { ListPackingTemplatesUseCase } from '@travel/application/use-case/ListPackingTemplatesUseCase';
import { RenamePackingCategoryUseCase } from '@travel/application/use-case/RenamePackingCategoryUseCase';
import { SaveTripPackingAsTemplateUseCase } from '@travel/application/use-case/SaveTripPackingAsTemplateUseCase';
import { SetPackingItemPackedUseCase } from '@travel/application/use-case/SetPackingItemPackedUseCase';
import { UnpackTripItemsUseCase } from '@travel/application/use-case/UnpackTripItemsUseCase';
import { UpdatePackingItemUseCase } from '@travel/application/use-case/UpdatePackingItemUseCase';
import { UpdatePackingTemplateUseCase } from '@travel/application/use-case/UpdatePackingTemplateUseCase';
import {
  packingItemFixture,
  packingTemplateFixture,
} from '@travel/domain/entity/mocks/packing.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { PackingQuantityMode } from '@travel/domain/enum';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const spies = {
  apply: jest.fn(),
  clear: jest.fn(),
  create: jest.fn(),
  createTemplate: jest.fn(),
  deleteItem: jest.fn(),
  deleteTemplate: jest.fn(),
  families: jest.fn(),
  get: jest.fn(),
  getTemplate: jest.fn(),
  list: jest.fn(),
  rename: jest.fn(),
  save: jest.fn(),
  set: jest.fn(),
  unpack: jest.fn(),
  update: jest.fn(),
  updateTemplate: jest.fn(),
  users: jest.fn(),
};
const trip = tripFixture();
const full = packingItemFixture({
  notes: 'n',
  packedAt: new Date('2026-12-05T13:10:00Z'),
  packedBy: 'user-9',
  quantity: 1,
  quantityMax: 7,
  quantityMode: PackingQuantityMode.PER_DAY,
  toBuy: true,
  travelerId: 'tr-1',
});
const plain = packingItemFixture({ id: 'pack-2', name: 'Belt' });

let setup: PackingService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);
  spies.users.mockResolvedValue([{ id: 'user-9', name: 'Maria' }]);

  const module = await Test.createTestingModule({
    providers: [
      PackingService,
      provide(GetTripPackingUseCase, spies.get),
      provide(CreatePackingItemsUseCase, spies.create),
      provide(UpdatePackingItemUseCase, spies.update),
      provide(DeletePackingItemUseCase, spies.deleteItem),
      provide(SetPackingItemPackedUseCase, spies.set),
      provide(ClearPackingItemPackedUseCase, spies.clear),
      provide(UnpackTripItemsUseCase, spies.unpack),
      provide(RenamePackingCategoryUseCase, spies.rename),
      provide(ApplyPackingTemplatesUseCase, spies.apply),
      provide(SaveTripPackingAsTemplateUseCase, spies.save),
      provide(ListPackingTemplatesUseCase, spies.list),
      provide(GetPackingTemplateUseCase, spies.getTemplate),
      provide(CreatePackingTemplateUseCase, spies.createTemplate),
      provide(UpdatePackingTemplateUseCase, spies.updateTemplate),
      provide(DeletePackingTemplateUseCase, spies.deleteTemplate),
      provide(FindUsersByIdsUseCase, spies.users),
      provide(GetUserFamilyAccessUseCase, spies.families),
    ],
  }).compile();

  setup = module.get(PackingService);
});

describe('PackingService (spec 156)', () => {
  it('SHOULD read the list with the effective quantity, omitting absent optionals AND naming travelers', async () => {
    spies.get.mockResolvedValue({
      canWrite: true,
      categories: [{ key: 'clothes', name: 'Clothes', packed: 1, preset: 'CLOTHES', total: 2 }],
      counts: { packed: 1, toBuy: 1, total: 2 },
      items: [full, plain],
      trip,
      tripDays: 15,
    });

    const result = await setup.get('user-1', 'trip-1');

    expect(spies.get).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: OwnerType.USER, ownerId: 'user-1' },
          { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
        ],
        tripId: 'trip-1',
      }),
    );
    expect(result.items?.[0]).toEqual({
      category: 'Clothes',
      categoryKey: 'clothes',
      effectiveQuantity: 7,
      id: 'pack-1',
      name: 'Socks',
      notes: 'n',
      packedAt: '2026-12-05T13:10:00.000Z',
      packedBy: 'user-9',
      quantity: 1,
      quantityMax: 7,
      quantityMode: 'PER_DAY',
      toBuy: true,
      travelerId: 'tr-1',
    });
    expect(result.items?.[1]).toEqual({
      category: 'Clothes',
      categoryKey: 'clothes',
      id: 'pack-2',
      name: 'Belt',
      quantityMode: 'NONE',
    });
    expect(result.categories[0]).toMatchObject({ preset: 'CLOTHES' });
    expect(result.lookups?.travelers[0]).toEqual({
      id: 'tr-1',
      isMe: true,
      kind: 'MEMBER',
      name: 'Test User',
    });
    expect(result.lookups?.travelers[1].isMe).toBe(false);
    expect(result.lookups?.users).toEqual([
      { id: 'user-1', name: 'Test User' },
      { id: 'user-9', name: 'Maria' },
    ]);
    expect(spies.users).toHaveBeenCalledWith({ ids: ['user-9'] });
  });
  it('SHOULD answer the summary without items or lookups', async () => {
    spies.get.mockResolvedValue({
      canWrite: false,
      categories: [{ key: 'afazeres', name: 'Afazeres', packed: 0, preset: null, total: 1 }],
      counts: { packed: 0, toBuy: 0, total: 1 },
      items: [],
      trip,
      tripDays: 15,
    });

    const result = await setup.get('user-1', 'trip-1', true);

    expect(result).toEqual({
      canWrite: false,
      categories: [{ key: 'afazeres', name: 'Afazeres', packed: 0, total: 1 }],
      counts: { packed: 0, toBuy: 0, total: 1 },
      tripDays: 15,
    });
    expect(spies.get).toHaveBeenCalledWith(expect.objectContaining({ summary: true }));
  });
  it('SHOULD write items AND answer them with lookups', async () => {
    spies.create.mockResolvedValue({ items: [plain], trip });
    spies.update.mockResolvedValue({ item: full, trip });
    spies.apply.mockResolvedValue({ created: 1, items: [plain], skipped: 2, trip });

    await expect(
      setup.createItems('user-1', 'trip-1', { category: 'c', name: 'n' }),
    ).resolves.toMatchObject({
      items: [{ id: 'pack-2' }],
    });
    await expect(setup.updateItem('user-1', 'pack-1', { toBuy: true })).resolves.toMatchObject({
      item: { id: 'pack-1' },
      lookups: { travelers: expect.any(Array) },
    });
    await expect(
      setup.apply('user-1', 'trip-1', { locale: 'pt-BR', templates: [{ preset: 'BASIC' }] }),
    ).resolves.toMatchObject({ created: 1, skipped: 2 });
    expect(spies.apply).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'pt-BR', tripId: 'trip-1', userId: 'user-1' }),
    );
  });
  it('SHOULD tick, untick, delete, unpack AND rename', async () => {
    spies.set.mockResolvedValue({ item: full, trip });
    spies.clear.mockResolvedValue({ item: plain, trip });
    spies.unpack.mockResolvedValue({ unpacked: 3 });
    spies.rename.mockResolvedValue({ ids: ['a'], updated: 1 });

    await expect(setup.setPacked('user-1', 'pack-1')).resolves.toMatchObject({
      item: { id: 'pack-1' },
    });
    await expect(setup.clearPacked('user-1', 'pack-2')).resolves.toMatchObject({
      item: { id: 'pack-2' },
    });
    await setup.deleteItem('user-1', 'pack-1');
    await expect(setup.unpack('user-1', 'trip-1', { scope: 'ALL' })).resolves.toEqual({
      unpacked: 3,
    });
    await expect(setup.renameCategory('user-1', 'trip-1', { from: 'a', to: 'b' })).resolves.toEqual(
      {
        itemIds: ['a'],
        updated: 1,
      },
    );
    expect(spies.deleteItem).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'pack-1', userId: 'user-1' }),
    );
  });
  it('SHOULD list templates with the preset, read, create, update, save AND delete one', async () => {
    const template = packingTemplateFixture();

    spies.list.mockResolvedValue({
      items: [
        {
          canWrite: true,
          categoryCount: 1,
          id: 'ptpl-1',
          itemCount: 1,
          name: 'My bag',
          owner: OwnerType.USER,
          ownerId: 'user-1',
        },
      ],
      presets: [
        {
          items: [
            { category: 'Clothes', name: 'Socks', quantity: 4, quantityMode: 'FIXED' },
            { category: 'Clothes', name: 'Belt', quantityMode: 'NONE' },
          ],
          key: 'BASIC',
          name: 'Basic bag',
        },
      ],
    });
    spies.getTemplate.mockResolvedValue({ canWrite: true, template });
    spies.createTemplate.mockResolvedValue(template);
    spies.updateTemplate.mockResolvedValue(template);
    spies.save.mockResolvedValue(template);

    const list = await setup.listTemplates('user-1', 'en-US');

    expect(list.items[0]).toMatchObject({ categoryCount: 1, ownerType: 'USER' });
    expect(list.presets[0].items).toEqual([
      { category: 'Clothes', name: 'Socks', quantity: 4, quantityMode: 'FIXED' },
      { category: 'Clothes', name: 'Belt', quantityMode: 'NONE' },
    ]);
    await expect(setup.getTemplate('user-1', 'ptpl-1')).resolves.toMatchObject({
      canWrite: true,
      template: { id: 'ptpl-1', items: [{ perTraveler: true, quantityMax: 7 }] },
    });
    await expect(setup.createTemplate('user-1', { name: 'x' })).resolves.toMatchObject({
      template: { id: 'ptpl-1' },
    });
    await expect(setup.updateTemplate('user-1', 'ptpl-1', { name: 'y' })).resolves.toMatchObject({
      template: { id: 'ptpl-1' },
    });
    await expect(setup.saveAsTemplate('user-1', 'trip-1', { name: 'z' })).resolves.toMatchObject({
      template: { id: 'ptpl-1' },
    });
    await setup.deleteTemplate('user-1', 'ptpl-1');
    expect(spies.deleteTemplate).toHaveBeenCalledWith(expect.objectContaining({ id: 'ptpl-1' }));
  });
  it('SHOULD write a template item with its notes', async () => {
    spies.getTemplate.mockResolvedValue({
      canWrite: false,
      template: packingTemplateFixture({
        items: [
          {
            category: 'Clothes',
            name: 'Socks',
            notes: 'warm',
            perTraveler: false,
            quantity: null,
            quantityMax: null,
            quantityMode: PackingQuantityMode.NONE,
          },
        ],
      }),
    });

    await expect(setup.getTemplate('user-1', 'ptpl-1')).resolves.toMatchObject({
      template: { items: [{ notes: 'warm' }] },
    });
  });
});
