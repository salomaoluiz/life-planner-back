import { Test } from '@nestjs/testing';

import { ChecklistService } from '@api/travel/v1/checklist.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyChecklistTemplatesUseCase } from '@travel/application/use-case/ApplyChecklistTemplatesUseCase';
import { ClearChecklistItemDoneUseCase } from '@travel/application/use-case/ClearChecklistItemDoneUseCase';
import { CreateChecklistItemsUseCase } from '@travel/application/use-case/CreateChecklistItemsUseCase';
import { CreateChecklistTemplateUseCase } from '@travel/application/use-case/CreateChecklistTemplateUseCase';
import { DeleteChecklistItemUseCase } from '@travel/application/use-case/DeleteChecklistItemUseCase';
import { DeleteChecklistTemplateUseCase } from '@travel/application/use-case/DeleteChecklistTemplateUseCase';
import { GetChecklistTemplateUseCase } from '@travel/application/use-case/GetChecklistTemplateUseCase';
import { GetTripChecklistUseCase } from '@travel/application/use-case/GetTripChecklistUseCase';
import { ListChecklistTemplatesUseCase } from '@travel/application/use-case/ListChecklistTemplatesUseCase';
import { SaveTripChecklistAsTemplateUseCase } from '@travel/application/use-case/SaveTripChecklistAsTemplateUseCase';
import { SetChecklistItemDoneUseCase } from '@travel/application/use-case/SetChecklistItemDoneUseCase';
import { UpdateChecklistItemUseCase } from '@travel/application/use-case/UpdateChecklistItemUseCase';
import { UpdateChecklistTemplateUseCase } from '@travel/application/use-case/UpdateChecklistTemplateUseCase';
import {
  checklistItemFixture,
  checklistTemplateFixture,
} from '@travel/domain/entity/mocks/checklist.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { ChecklistState } from '@travel/domain/enum';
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
  save: jest.fn(),
  set: jest.fn(),
  update: jest.fn(),
  updateTemplate: jest.fn(),
  users: jest.fn(),
};
const trip = tripFixture();
const item = checklistItemFixture({
  daysBefore: 30,
  doneAt: new Date('2026-12-05T13:10:00Z'),
  doneBy: 'user-9',
  notes: 'n',
  travelerId: 'tr-1',
});
const plain = checklistItemFixture({ daysBefore: null, id: 'item-2', title: 'Keys' });
const dueItem = { ...item, dueDate: '2027-03-13', state: ChecklistState.DONE };

let setup: ChecklistService;

function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);
  spies.users.mockResolvedValue([{ id: 'user-9', name: 'Maria' }]);

  const module = await Test.createTestingModule({
    providers: [
      ChecklistService,
      provide(GetTripChecklistUseCase, spies.get),
      provide(CreateChecklistItemsUseCase, spies.create),
      provide(UpdateChecklistItemUseCase, spies.update),
      provide(DeleteChecklistItemUseCase, spies.deleteItem),
      provide(SetChecklistItemDoneUseCase, spies.set),
      provide(ClearChecklistItemDoneUseCase, spies.clear),
      provide(ApplyChecklistTemplatesUseCase, spies.apply),
      provide(SaveTripChecklistAsTemplateUseCase, spies.save),
      provide(ListChecklistTemplatesUseCase, spies.list),
      provide(GetChecklistTemplateUseCase, spies.getTemplate),
      provide(CreateChecklistTemplateUseCase, spies.createTemplate),
      provide(UpdateChecklistTemplateUseCase, spies.updateTemplate),
      provide(DeleteChecklistTemplateUseCase, spies.deleteTemplate),
      provide(FindUsersByIdsUseCase, spies.users),
      provide(GetUserFamilyAccessUseCase, spies.families),
    ],
  }).compile();

  setup = module.get(ChecklistService);
});

describe('ChecklistService (spec 155)', () => {
  it('SHOULD read the checklist omitting absent optionals AND naming travelers and users', async () => {
    spies.get.mockResolvedValue({
      canWrite: true,
      counts: { done: 1, dueSoon: 0, late: 0, noDeadline: 1, total: 2 },
      items: [dueItem, { ...plain, dueDate: null, state: ChecklistState.NO_DEADLINE }],
      nextDue: '2027-03-13',
      suggestedPreset: 'INTERNATIONAL',
      trip,
    });

    const result = await setup.get('user-1', 'trip-1', { today: '2026-12-08' });

    expect(spies.get).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: OwnerType.USER, ownerId: 'user-1' },
          { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
        ],
        today: '2026-12-08',
        tripId: 'trip-1',
      }),
    );
    expect(result.items[0]).toEqual({
      daysBefore: 30,
      doneAt: '2026-12-05T13:10:00.000Z',
      doneBy: 'user-9',
      dueDate: '2027-03-13',
      group: 'DOCUMENTS',
      id: 'item-1',
      notes: 'n',
      state: 'DONE',
      title: 'Passport',
      travelerId: 'tr-1',
    });
    expect(result.items[1]).toEqual({
      group: 'DOCUMENTS',
      id: 'item-2',
      state: 'NO_DEADLINE',
      title: 'Keys',
    });
    expect(result.nextDue).toBe('2027-03-13');
    expect(result.lookups?.travelers[0]).toEqual({ id: 'tr-1', kind: 'MEMBER', name: 'Test User' });
    expect(result.lookups?.users).toEqual([
      { id: 'user-1', name: 'Test User' },
      { id: 'user-9', name: 'Maria' },
    ]);
  });
  it('SHOULD skip the lookups of the summary AND omit nextDue when there is none', async () => {
    spies.get.mockResolvedValue({
      canWrite: false,
      counts: { done: 0, dueSoon: 0, late: 0, noDeadline: 0, total: 0 },
      items: [],
      nextDue: null,
      suggestedPreset: 'DOMESTIC',
      trip,
    });

    const result = await setup.get('user-1', 'trip-1', { summary: true, today: '2026-12-08' });

    expect(result).not.toHaveProperty('nextDue');
    expect(result.lookups).toBeUndefined();
    expect(spies.users).not.toHaveBeenCalled();
  });
  it('SHOULD create items AND answer them with the state against today', async () => {
    spies.create.mockResolvedValue({ items: [plain], trip });

    const result = await setup.createItems('user-1', 'trip-1', { title: 'Keys' });

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Keys', tripId: 'trip-1', userId: 'user-1' }),
    );
    expect(result.items[0]).toMatchObject({ id: 'item-2', state: 'NO_DEADLINE' });
    expect(result.lookups.travelers).toHaveLength(2);
  });
  it('SHOULD update, tick AND untick one item', async () => {
    spies.update.mockResolvedValue({ item: plain, trip });
    spies.set.mockResolvedValue({ item, trip });
    spies.clear.mockResolvedValue({ item: plain, trip });

    await expect(setup.updateItem('user-1', 'item-2', { title: 'x' })).resolves.toMatchObject({
      item: { id: 'item-2' },
    });
    await expect(setup.setDone('user-1', 'item-1')).resolves.toMatchObject({
      item: { doneBy: 'user-9', state: 'DONE' },
    });
    await expect(setup.clearDone('user-1', 'item-2')).resolves.toMatchObject({
      item: { state: 'NO_DEADLINE' },
    });
    expect(spies.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'item-2', title: 'x' }),
    );
    expect(spies.set).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'item-1', userId: 'user-1' }),
    );
  });
  it('SHOULD delete an item', async () => {
    await setup.deleteItem('user-1', 'item-1');

    expect(spies.deleteItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-1' }));
  });
  it('SHOULD apply templates AND answer created, skipped AND the created items', async () => {
    spies.apply.mockResolvedValue({ created: 1, items: [plain], skipped: 2, trip });

    const result = await setup.apply('user-1', 'trip-1', {
      locale: 'pt-BR',
      templates: [{ preset: 'HOME' }],
    });

    expect(spies.apply).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'pt-BR', tripId: 'trip-1', userId: 'user-1' }),
    );
    expect(result).toMatchObject({ created: 1, skipped: 2 });
    expect(result.items).toHaveLength(1);
  });
  it('SHOULD list the presets AND the templates with canWrite', async () => {
    spies.list.mockResolvedValue({
      items: [
        {
          canWrite: false,
          id: 'tp-1',
          itemCount: 3,
          name: 'Europe',
          nameKey: 'europe',
          owner: 'FAMILY',
          ownerId: 'fam-1',
        },
      ],
      presets: [
        {
          items: [
            { daysBefore: 7, group: 'MONEY', perTraveler: false, title: 'Bank' },
            { group: 'OTHER', perTraveler: true, title: 'Keys' },
          ],
          key: 'HOME',
          name: 'Home',
        },
      ],
    });

    const result = await setup.listTemplates('user-1', 'en-US');

    expect(result.items[0]).toEqual({
      canWrite: false,
      id: 'tp-1',
      itemCount: 3,
      name: 'Europe',
      ownerId: 'fam-1',
      ownerType: 'FAMILY',
    });
    expect(result.presets[0].items[0]).toEqual({
      daysBefore: 7,
      group: 'MONEY',
      perTraveler: false,
      title: 'Bank',
    });
    expect(result.presets[0].items[1]).not.toHaveProperty('daysBefore');
  });
  it('SHOULD read, create, update, delete AND save a template', async () => {
    const template = checklistTemplateFixture();

    spies.getTemplate.mockResolvedValue({ canWrite: true, template });
    spies.createTemplate.mockResolvedValue(template);
    spies.updateTemplate.mockResolvedValue(template);
    spies.save.mockResolvedValue(template);

    await expect(setup.getTemplate('user-1', 'tpl-1')).resolves.toMatchObject({
      canWrite: true,
      template: { id: 'tpl-1', ownerType: 'USER' },
    });
    await expect(setup.createTemplate('user-1', { name: 'x' })).resolves.toMatchObject({
      template: { items: [{ daysBefore: 7, group: 'MONEY', perTraveler: false }] },
    });
    await setup.updateTemplate('user-1', 'tpl-1', { name: 'y' });
    await setup.saveAsTemplate('user-1', 'trip-1', { name: 'z' });
    await setup.deleteTemplate('user-1', 'tpl-1');

    expect(spies.updateTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'tpl-1', name: 'y' }),
    );
    expect(spies.save).toHaveBeenCalledWith(
      expect.objectContaining({ tripId: 'trip-1', userId: 'user-1' }),
    );
    expect(spies.deleteTemplate).toHaveBeenCalledWith(expect.objectContaining({ id: 'tpl-1' }));
  });
});
