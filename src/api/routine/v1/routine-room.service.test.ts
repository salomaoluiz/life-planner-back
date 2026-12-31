import { Test } from '@nestjs/testing';

import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutineRoomService } from '@api/routine/v1/routine-room.service';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { CreateRoutineRoomUseCase } from '@routine/application/use-case/CreateRoutineRoomUseCase';
import { DeleteRoutineRoomUseCase } from '@routine/application/use-case/DeleteRoutineRoomUseCase';
import { GetMaintenanceListUseCase } from '@routine/application/use-case/GetMaintenanceListUseCase';
import { ListRoutineRoomsUseCase } from '@routine/application/use-case/ListRoutineRoomsUseCase';
import { ReorderRoutineRoomsUseCase } from '@routine/application/use-case/ReorderRoutineRoomsUseCase';
import { UpdateRoutineRoomUseCase } from '@routine/application/use-case/UpdateRoutineRoomUseCase';
import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { owner: 'FAMILY', ownerId: 'fam-1' },
];
const uuid = '3f1a2b3c-1111-4222-8333-444455556666';
const spies = {
  access: jest.fn(),
  clock: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  iconCatalog: jest.fn(),
  list: jest.fn(),
  maintenance: jest.fn(),
  reorder: jest.fn(),
  snapshots: jest.fn(),
  update: jest.fn(),
  users: jest.fn(),
};

function item() {
  return {
    frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' },
    lastDone: {
      daysAgo: 4,
      doneById: 'user-2',
      doneByName: 'Ana',
      doneOn: '2026-12-20',
      note: null,
    },
    lastDoneBefore: null,
    maintenance: { automatic: true, value: true },
    name: 'Filter',
    next: { daysUntil: 86, dueDate: '2027-03-20', state: 'PENDING' },
    ownerId: 'fam-1',
    ownerType: 'FAMILY',
    readOnly: false,
    roomId: null,
    routineId: uuid,
    scheduleMode: 'FROM_LAST_DONE',
    stockLinks: [{ itemId: 'item-1', position: 0, quantity: 0.2, unit: 'kilogram' }],
    stockMode: 'ASK',
    // Inside the use case only: must not reach the output.
    task: { creatorId: 'secret-user' },
    taskId: uuid,
  };
}
async function setup(): Promise<RoutineRoomService> {
  jest.resetAllMocks();
  spies.access.mockResolvedValue({
    accessibleOwners: owners,
    familyNames: new Map([['fam-1', 'Family One']]),
  });
  spies.clock.mockResolvedValue({ minutes: 600, timeZone: 'Asia/Tokyo', today: '2026-12-24' });
  spies.iconCatalog.mockResolvedValue(['home']);
  spies.snapshots.mockResolvedValue(new Map());

  const module = await Test.createTestingModule({
    providers: [
      RoutineRoomService,
      {
        provide: RoutineContextService,
        useValue: { access: spies.access, clock: spies.clock, iconCatalog: spies.iconCatalog },
      },
      { provide: ListRoutineRoomsUseCase, useValue: { execute: spies.list } },
      { provide: CreateRoutineRoomUseCase, useValue: { execute: spies.create } },
      { provide: UpdateRoutineRoomUseCase, useValue: { execute: spies.update } },
      { provide: ReorderRoutineRoomsUseCase, useValue: { execute: spies.reorder } },
      { provide: DeleteRoutineRoomUseCase, useValue: { execute: spies.delete } },
      { provide: GetMaintenanceListUseCase, useValue: { execute: spies.maintenance } },
      { provide: FindUsersByIdsUseCase, useValue: { execute: spies.users } },
      { provide: RoutineStockService, useValue: { snapshots: spies.snapshots } },
    ],
  }).compile();

  return module.get(RoutineRoomService);
}

describe('RoutineRoomService', () => {
  it('SHOULD list with the locale AND map the owner as { type, id } with the task count', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({
      items: [roomViewFixture({ owner: 'FAMILY' as never, ownerId: 'fam-1', taskCount: 4 })],
      readOnly: true,
    });

    const result = await service.list('user-1', { locale: 'pt-BR', ownerId: uuid });

    expect(spies.list).toHaveBeenCalledWith({
      accessibleOwners: owners,
      locale: 'pt-BR',
      ownerId: uuid,
    });
    expect(result.readOnly).toBe(true);
    expect(result.items[0]).toEqual({
      color: '#C2410C',
      icon: 'silverware-fork-knife',
      id: 'room-1',
      name: 'Kitchen',
      owner: { id: 'fam-1', type: 'FAMILY' },
      position: 0,
      taskCount: 4,
    });
    expect(JSON.stringify(result)).not.toMatch(/createdAt|updatedAt|email/i);
  });

  it('SHOULD refuse an unknown key, a bad locale AND a non-uuid owner with a validation error', async () => {
    const service = await setup();

    await expect(service.list('user-1', { other: 1, ownerId: uuid })).rejects.toThrow(
      ValidationError,
    );
    await expect(service.list('user-1', { locale: 'xx', ownerId: uuid })).rejects.toThrow(
      ValidationError,
    );
    await expect(service.list('user-1', { ownerId: 'nope' })).rejects.toThrow(ValidationError);
    expect(spies.list).not.toHaveBeenCalled();
  });

  it('SHOULD create after checking the name, the color AND the icon catalog', async () => {
    const service = await setup();
    const body = {
      color: '#2E7D32',
      icon: 'home',
      name: ' Office ',
      ownerId: uuid,
      ownerType: 'USER',
    };

    spies.create.mockResolvedValue(roomViewFixture({ name: 'Office' }));

    await expect(service.create('user-1', body)).resolves.toMatchObject({
      item: { name: 'Office', taskCount: 0 },
    });
    expect(spies.iconCatalog).toHaveBeenCalledWith('home');
    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: owners,
        iconCatalog: ['home'],
        name: 'Office',
        userId: 'user-1',
      }),
    );
    await expect(service.create('user-1', { ...body, name: ' ' })).rejects.toThrow(ValidationError);
    await expect(service.create('user-1', { ...body, name: 'x'.repeat(41) })).rejects.toThrow(
      ValidationError,
    );
    await expect(service.create('user-1', { ...body, color: 'red' })).rejects.toThrow(
      ValidationError,
    );
    await expect(service.create('user-1', { ...body, extra: true })).rejects.toThrow(
      ValidationError,
    );
    expect(spies.create).toHaveBeenCalledTimes(1);
  });

  it('SHOULD update with at least one field AND reorder with the ids', async () => {
    const service = await setup();

    spies.update.mockResolvedValue(roomViewFixture({ name: 'Den' }));
    spies.reorder.mockResolvedValue([roomViewFixture({ id: 'a' }), roomViewFixture({ id: 'b' })]);

    await expect(service.update('user-1', uuid, { name: 'Den' })).resolves.toMatchObject({
      item: { name: 'Den' },
    });
    expect(spies.update).toHaveBeenCalledWith(
      expect.objectContaining({ accessibleOwners: owners, name: 'Den', roomId: uuid }),
    );
    await expect(service.update('user-1', uuid, {})).rejects.toThrow(ValidationError);

    const order = await service.reorder('user-1', {
      ids: [uuid],
      locale: 'en-US',
      ownerId: uuid,
      ownerType: 'USER',
    });

    expect(order.items.map((room) => room.id)).toEqual(['a', 'b']);
    expect(spies.reorder).toHaveBeenCalledWith(
      expect.objectContaining({ accessibleOwners: owners, ids: [uuid], locale: 'en-US' }),
    );
    await expect(
      service.reorder('user-1', { ids: ['x'], ownerId: uuid, ownerType: 'USER' }),
    ).rejects.toThrow(ValidationError);
  });

  it('SHOULD delete with the readable owners', async () => {
    const service = await setup();

    await service.delete('user-1', uuid);

    expect(spies.delete).toHaveBeenCalledWith({ accessibleOwners: owners, roomId: uuid });
  });

  it('SHOULD build the maintenance list with the user clock, ONE names loader AND the family names', async () => {
    const service = await setup();
    const room = { color: '#2E7D32', icon: 'home', id: uuid, name: 'Kitchen', position: 0 };

    spies.users.mockResolvedValue([{ email: 'a@example.com', id: 'user-2', name: 'Ana' }]);
    spies.maintenance.mockResolvedValue({
      counts: { later: 0, overdue: 0, soon: 1 },
      owners: [
        { id: 'user-1', readOnly: false, type: 'USER' },
        { id: 'fam-1', readOnly: true, type: 'FAMILY' },
      ],
      rooms: [room],
      routines: [{ color: '#111111', icon: 'home', id: uuid, name: 'House' }],
      sections: { later: [], overdue: [], soon: [item()] },
      today: '2026-12-24',
    });

    spies.snapshots.mockResolvedValue(
      new Map([
        [
          'item-1',
          {
            description: 'Dog food',
            id: 'item-1',
            owner: 'USER',
            ownerId: 'user-1',
            quantity: 1.2,
            unit: 'kilogram',
          },
        ],
      ]),
    );

    const result = await service.maintenance('user-1', { ownerId: uuid, roomId: 'NONE' });
    const input = spies.maintenance.mock.calls[0][0];

    // Spec 186: ONE batched stock read for the whole list, the links without the forecast date.
    expect(spies.snapshots).toHaveBeenCalledTimes(1);
    expect(result.sections.soon[0]).toMatchObject({
      stockItems: [
        {
          description: 'Dog food',
          itemId: 'item-1',
          quantity: '0.200',
          state: 'OK',
          stockQuantity: '1.200',
          timesLeft: 6,
          unit: 'kilogram',
        },
      ],
      stockMode: 'ASK',
    });
    expect(result.sections.soon[0].stockItems[0]).not.toHaveProperty('forecastEmptyDate');

    expect(input).toMatchObject({
      accessibleOwners: owners,
      clock: { minutes: 600, today: '2026-12-24' },
      ownerId: uuid,
      roomId: 'NONE',
      userId: 'user-1',
    });
    await expect(input.loadUserNames(['user-2'])).resolves.toEqual(new Map([['user-2', 'Ana']]));
    expect(spies.users).toHaveBeenCalledTimes(1);
    expect(result.owners).toEqual([
      { id: 'user-1', name: '', readOnly: false, type: 'USER' },
      { id: 'fam-1', name: 'Family One', readOnly: true, type: 'FAMILY' },
    ]);
    expect(result.sections.soon[0]).not.toHaveProperty('task');
    expect(result.rooms).toEqual([room]);
    expect(JSON.stringify(result)).not.toMatch(/secret-user|@example|creator|email/i);
  });

  it('SHOULD refuse a roomId that is neither a uuid nor NONE', async () => {
    const service = await setup();

    await expect(service.maintenance('user-1', { roomId: 'kitchen' })).rejects.toThrow(
      ValidationError,
    );
    expect(spies.maintenance).not.toHaveBeenCalled();
  });

  it('SHOULD name a family owner with an empty string WHEN the family name is unknown', async () => {
    const service = await setup();

    spies.access.mockResolvedValue({ accessibleOwners: owners, familyNames: new Map() });
    spies.maintenance.mockResolvedValue({
      counts: { later: 0, overdue: 0, soon: 0 },
      owners: [{ id: 'fam-1', readOnly: false, type: 'FAMILY' }],
      rooms: [],
      routines: [],
      sections: { later: [], overdue: [], soon: [] },
      today: '2026-12-24',
    });

    const result = await service.maintenance('user-1', {});

    expect(result.owners).toEqual([{ id: 'fam-1', name: '', readOnly: false, type: 'FAMILY' }]);
  });
});
