import { Test } from '@nestjs/testing';

import { DeferredJson } from '@api/activity/ActivityRecorder';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { AddTemplateTasksToRoutineUseCase } from '@routine/application/use-case/AddTemplateTasksToRoutineUseCase';
import { CreateRoutineWithTasksUseCase } from '@routine/application/use-case/CreateRoutineWithTasksUseCase';
import { DeleteRoutineTemplateUseCase } from '@routine/application/use-case/DeleteRoutineTemplateUseCase';
import { GetRoutineTemplateUseCase } from '@routine/application/use-case/GetRoutineTemplateUseCase';
import { ListRoutineTemplatesUseCase } from '@routine/application/use-case/ListRoutineTemplatesUseCase';
import { SaveRoutineAsTemplateUseCase } from '@routine/application/use-case/SaveRoutineAsTemplateUseCase';
import { UpdateRoutineTemplateUseCase } from '@routine/application/use-case/UpdateRoutineTemplateUseCase';
import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  routineTemplateFixture,
  routineTemplateTaskFixture,
} from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { ValidationError } from '@shared/domain/error/ValidationError';

const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { owner: 'FAMILY', ownerId: 'fam-1' },
];
const spies = {
  access: jest.fn(),
  add: jest.fn(),
  clock: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  get: jest.fn(),
  iconCatalog: jest.fn(),
  list: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
};
function view(overrides = {}) {
  return {
    ...routineTemplateFixture(overrides),
    canWrite: true,
    taskCount: 2,
    taskPreview: ['A', 'B'],
  };
}
const uuid = '3f1a2b3c-1111-4222-8333-444455556666';

async function setup(): Promise<RoutineTemplateService> {
  jest.resetAllMocks();
  spies.access.mockResolvedValue({
    accessibleOwners: owners,
    familyNames: new Map([['fam-1', 'Family One']]),
  });
  spies.clock.mockResolvedValue({ minutes: 600, timeZone: 'UTC', today: '2026-12-24' });

  const module = await Test.createTestingModule({
    providers: [
      RoutineTemplateService,
      {
        provide: RoutineContextService,
        useValue: { access: spies.access, clock: spies.clock, iconCatalog: spies.iconCatalog },
      },
      { provide: ListRoutineTemplatesUseCase, useValue: { execute: spies.list } },
      { provide: GetRoutineTemplateUseCase, useValue: { execute: spies.get } },
      { provide: SaveRoutineAsTemplateUseCase, useValue: { execute: spies.save } },
      { provide: UpdateRoutineTemplateUseCase, useValue: { execute: spies.update } },
      { provide: DeleteRoutineTemplateUseCase, useValue: { execute: spies.delete } },
      { provide: AddTemplateTasksToRoutineUseCase, useValue: { execute: spies.add } },
      { provide: CreateRoutineWithTasksUseCase, useValue: { execute: spies.create } },
    ],
  }).compile();

  return module.get(RoutineTemplateService);
}

describe('RoutineTemplateService', () => {
  it('SHOULD list passing the locale AND map presets, groups and items with the family name', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({
      groups: [{ key: 'HOME', name: 'Casa' }],
      items: [view({ owner: 'FAMILY', ownerId: 'fam-1' }), view({ id: 'b' })],
      presets: [
        {
          color: '#0E6B4F',
          description: 'd',
          group: 'HOME',
          icon: 'home',
          key: 'HOME_KITCHEN',
          name: 'n',
          tasks: [routineTemplateTaskFixture()],
        },
      ],
    });

    const result = await service.list('user-1', { locale: 'pt-BR' });

    expect(spies.list).toHaveBeenCalledWith({ accessibleOwners: owners, locale: 'pt-BR' });
    expect(result.items[0].owner).toEqual({ id: 'fam-1', name: 'Family One', type: 'FAMILY' });
    expect(result.items[1].owner).toEqual({ id: 'user-1', name: '', type: 'USER' });
    expect(result.presets[0].tasks[0]).toEqual({
      frequency: expect.any(Object),
      maintenance: null,
      name: 'Feed',
      notes: null,
      room: null,
      scheduleMode: 'CALENDAR',
      time: { kind: 'ANY' },
      weight: 2,
    });
    expect(JSON.stringify(result)).not.toMatch(/creator|email/i);
  });

  it('SHOULD name a family owner with an empty string WHEN the family name is unknown', async () => {
    const service = await setup();

    spies.access.mockResolvedValue({ accessibleOwners: owners, familyNames: new Map() });
    spies.list.mockResolvedValue({
      groups: [],
      items: [view({ owner: 'FAMILY', ownerId: 'fam-1' })],
      presets: [],
    });

    const result = await service.list('user-1', { locale: 'en-US' });

    expect(result.items[0].owner).toEqual({ id: 'fam-1', name: '', type: 'FAMILY' });
  });

  it('SHOULD map a preset task room as { key, name } AND a saved template task room as its name', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({
      groups: [],
      items: [],
      presets: [
        {
          color: '#475467',
          description: 'd',
          group: 'HOME',
          icon: 'tools',
          key: 'HOME_MAINTENANCE',
          name: 'n',
          tasks: [
            {
              ...routineTemplateTaskFixture(),
              maintenance: null,
              room: { key: 'KITCHEN', name: 'Kitchen' },
              scheduleMode: 'FROM_LAST_DONE',
            },
          ],
        },
      ],
    });
    spies.get.mockResolvedValue({
      tasks: [routineTemplateTaskFixture({ maintenance: false, room: 'Office' })],
      template: view(),
    });

    expect((await service.list('user-1', {})).presets[0].tasks[0]).toMatchObject({
      maintenance: null,
      room: { key: 'KITCHEN', name: 'Kitchen' },
      scheduleMode: 'FROM_LAST_DONE',
    });
    expect((await service.get('user-1', 'template-1')).template.tasks[0]).toMatchObject({
      maintenance: false,
      room: 'Office',
    });
  });

  it('SHOULD hand an unknown locale to the use case (it falls back) and refuse an unknown query key', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({ groups: [], items: [], presets: [] });
    await service.list('user-1', { locale: 'xx' });

    expect(spies.list).toHaveBeenCalledWith({ accessibleOwners: owners, locale: 'xx' });
    await expect(service.list('user-1', { other: '1' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read a template with its tasks', async () => {
    const service = await setup();

    spies.get.mockResolvedValue({ tasks: [routineTemplateTaskFixture()], template: view() });

    await expect(service.get('user-1', 'template-1')).resolves.toMatchObject({
      canWrite: true,
      template: { id: 'template-1', tasks: [{ name: 'Feed' }] },
    });
  });

  it('SHOULD answer 201 for a new template and 200 for a replace, with the same body', async () => {
    const service = await setup();

    spies.save.mockResolvedValueOnce({ created: true, template: view() });
    spies.save.mockResolvedValueOnce({ created: false, template: view() });

    const created = await service.saveAsTemplate('user-1', 'r-1', {
      mode: 'NEW',
      name: 'Mel',
      ownerId: uuid,
      ownerType: 'USER',
    });
    const replaced = await service.saveAsTemplate('user-1', 'r-1', {
      mode: 'REPLACE',
      templateId: uuid,
    });

    expect(created).toBeInstanceOf(DeferredJson);
    expect([created.status, replaced.status]).toEqual([201, 200]);
    expect(created.body).toEqual(replaced.body);
    expect(spies.save.mock.calls[1][0].input).toEqual({ mode: 'REPLACE', templateId: uuid });
  });

  it.each([
    { mode: 'NEW', name: 'Mel', ownerId: uuid, ownerType: 'USER', templateId: uuid },
    { mode: 'REPLACE', name: 'x', templateId: uuid },
    { mode: 'NEW', name: '', ownerId: uuid, ownerType: 'USER' },
    { mode: 'OTHER' },
  ])('SHOULD answer 400 for the save body %j', async (body) => {
    const service = await setup();

    await expect(service.saveAsTemplate('user-1', 'r-1', body)).rejects.toThrow(ValidationError);
    expect(spies.save).not.toHaveBeenCalled();
  });

  it('SHOULD update with the validated body and refuse an empty one', async () => {
    const service = await setup();

    spies.update.mockResolvedValue(view({ name: 'New' }));

    await expect(
      service.update('user-1', 'template-1', { description: null, name: 'New' }),
    ).resolves.toMatchObject({
      template: { name: 'New' },
    });
    expect(spies.update).toHaveBeenCalledWith({
      accessibleOwners: owners,
      description: null,
      id: 'template-1',
      name: 'New',
    });
    await expect(service.update('user-1', 'template-1', {})).rejects.toThrow(ValidationError);
  });

  it('SHOULD delete', async () => {
    const service = await setup();

    await service.delete('user-1', 'template-1');

    expect(spies.delete).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'template-1' });
  });

  it('SHOULD create a routine with tasks WITHOUT templateName in the use case input', async () => {
    const service = await setup();

    spies.iconCatalog.mockResolvedValue(['home']);
    spies.create.mockResolvedValue({
      roomsCreated: ['Garage'],
      routine: {
        ...routineFixture(),
        assigneeIds: [],
        readOnly: false,
        taskCount: 2,
        taskPreview: [],
      },
      taskCount: 2,
    });

    const result = await service.createWithTasks('user-1', {
      icon: 'home',
      name: 'House',
      tasks: [{ name: 'A' }],
      templateName: 'Weekly cleaning',
    });
    const input = spies.create.mock.calls[0][0];

    expect(input).not.toHaveProperty('templateName');
    expect(input).toMatchObject({
      accessibleOwners: owners,
      clock: { minutes: 600, today: '2026-12-24' },
      iconCatalog: ['home'],
      tasks: [{ name: 'A' }],
      userId: 'user-1',
    });
    expect(result).toMatchObject({
      item: { id: 'routine-1' },
      roomsCreated: ['Garage'],
      taskCount: 2,
    });
  });

  it('SHOULD refuse a templateName over 60 characters', async () => {
    const service = await setup();

    await expect(
      service.createWithTasks('user-1', { name: 'H', tasks: [], templateName: 'x'.repeat(61) }),
    ).rejects.toThrow(ValidationError);
    expect(spies.create).not.toHaveBeenCalled();
  });

  it('SHOULD answer the batch with created, skipped and the task items', async () => {
    const service = await setup();

    spies.add.mockResolvedValue({
      created: [taskFixture({ id: 'a' }), taskFixture({ id: 'b' })],
      roomsCreated: ['Garage'],
      skipped: ['Dust'],
    });

    const result = await service.batchTasks('user-1', 'r-1', {
      locale: 'pt-BR',
      tasks: [
        {
          frequency: { kind: 'ONCE' },
          maintenance: null,
          name: 'A',
          room: 'Garage',
          scheduleMode: 'CALENDAR',
          time: { kind: 'ANY' },
        },
      ],
    });

    expect(result).toMatchObject({ created: 2, roomsCreated: ['Garage'], skipped: ['Dust'] });
    expect(spies.add.mock.calls[0][0]).toMatchObject({
      locale: 'pt-BR',
      tasks: [{ maintenance: null, room: 'Garage', scheduleMode: 'CALENDAR' }],
    });
    expect(result.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(spies.add.mock.calls[0][0]).toMatchObject({
      clock: { minutes: 600, today: '2026-12-24' },
      routineId: 'r-1',
    });
    expect(JSON.stringify(result)).not.toContain('creator');
  });

  it.each([
    { tasks: [] },
    { tasks: [{ frequency: {}, name: 'A', startDate: '2026-01-01', time: {} }] },
    { tasks: [{ assigneeIds: [], frequency: {}, name: 'A', time: {} }] },
  ])('SHOULD answer 400 for the batch body %j', async (body) => {
    const service = await setup();

    await expect(service.batchTasks('user-1', 'r-1', body)).rejects.toThrow(ValidationError);
    expect(spies.add).not.toHaveBeenCalled();
  });
});
