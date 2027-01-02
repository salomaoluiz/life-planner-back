import { Test } from '@nestjs/testing';

import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { FoldCommentNoticeUseCase } from '@notification/application/use-case/FoldCommentNoticeUseCase';
import { RemoveCommentFromNoticesUseCase } from '@notification/application/use-case/RemoveCommentFromNoticesUseCase';
import { CountRoutineCommentsUseCase } from '@routine/application/use-case/CountRoutineCommentsUseCase';
import { CreateOccurrenceCommentUseCase } from '@routine/application/use-case/CreateOccurrenceCommentUseCase';
import { DeleteOccurrenceCommentUseCase } from '@routine/application/use-case/DeleteOccurrenceCommentUseCase';
import { GetOccurrenceCommentCountsUseCase } from '@routine/application/use-case/GetOccurrenceCommentCountsUseCase';
import { GetOccurrenceCommentsUseCase } from '@routine/application/use-case/GetOccurrenceCommentsUseCase';
import { MarkOccurrenceCommentsReadUseCase } from '@routine/application/use-case/MarkOccurrenceCommentsReadUseCase';
import { UpdateOccurrenceCommentUseCase } from '@routine/application/use-case/UpdateOccurrenceCommentUseCase';
import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { commentFixture } from '@routine/domain/entity/mocks/routineComment.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const F1 = '11111111-1111-4111-8111-111111111111';
const spies = {
  access: jest.fn(),
  clock: jest.fn(),
  counts: jest.fn(),
  create: jest.fn(),
  fold: jest.fn(),
  members: jest.fn(),
  notificationUsers: jest.fn(),
  read: jest.fn(),
  remove: jest.fn(),
  removeFromNotices: jest.fn(),
  runInTransaction: jest.fn(),
  thread: jest.fn(),
  totals: jest.fn(),
  update: jest.fn(),
  users: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { owner: 'FAMILY', ownerId: F1 },
];
const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: F1 });
const task = taskFixture();

function created(overrides: Record<string, unknown> = {}) {
  return {
    acceptedMemberIds: ['user-1', 'user-2'],
    floatingOpenDate: null,
    item: commentFixture({ authorId: 'user-1', mentions: [] }),
    mark: null,
    names: {},
    occurrenceOwnerId: null,
    routine: family,
    task,
    ...overrides,
  };
}
function member(userId: string, status = 'JOINED') {
  return { status, userId };
}
function preferences(userId: string) {
  return {
    disabledFamilyIds: new Set<string>(),
    preferences: {
      disabledTypes: [],
      locale: 'en-US',
      quietEndMinute: 0,
      quietStartMinute: 0,
      timeZone: 'America/Sao_Paulo',
      userId,
    },
  };
}
async function setup(): Promise<RoutineCommentService> {
  jest.resetAllMocks();
  spies.access.mockResolvedValue({ accessibleOwners: owners, familyNames: new Map() });
  spies.clock.mockResolvedValue({
    minutes: 600,
    timeZone: 'America/Sao_Paulo',
    today: '2026-12-23',
  });
  spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
  spies.members.mockResolvedValue([
    member('user-1'),
    member('user-2'),
    member('user-3', 'PENDING'),
  ]);
  spies.users.mockResolvedValue([
    { id: 'user-1', name: 'Zed Me' },
    { id: 'user-2', name: 'Ana' },
  ]);
  spies.notificationUsers.mockImplementation(async ({ userIds }: { userIds: string[] }) =>
    userIds.map((id) => preferences(id)),
  );

  const module = await Test.createTestingModule({
    providers: [
      RoutineCommentService,
      { provide: RoutineContextService, useValue: { access: spies.access, clock: spies.clock } },
      { provide: Database, useValue: { runInTransaction: spies.runInTransaction } },
      { provide: GetFamilyMembersUseCase, useValue: { execute: spies.members } },
      { provide: FindUsersByIdsUseCase, useValue: { execute: spies.users } },
      { provide: FindNotificationUsersUseCase, useValue: { execute: spies.notificationUsers } },
      { provide: FoldCommentNoticeUseCase, useValue: { execute: spies.fold } },
      { provide: RemoveCommentFromNoticesUseCase, useValue: { execute: spies.removeFromNotices } },
      { provide: GetOccurrenceCommentsUseCase, useValue: { execute: spies.thread } },
      { provide: CreateOccurrenceCommentUseCase, useValue: { execute: spies.create } },
      { provide: UpdateOccurrenceCommentUseCase, useValue: { execute: spies.update } },
      { provide: DeleteOccurrenceCommentUseCase, useValue: { execute: spies.remove } },
      { provide: MarkOccurrenceCommentsReadUseCase, useValue: { execute: spies.read } },
      { provide: GetOccurrenceCommentCountsUseCase, useValue: { execute: spies.counts } },
      { provide: CountRoutineCommentsUseCase, useValue: { execute: spies.totals } },
    ],
  }).compile();

  return module.get(RoutineCommentService);
}

describe('RoutineCommentService', () => {
  describe('create', () => {
    it('SHOULD write AND push to the mentioned members plus the owner, minus the author, in ONE transaction', async () => {
      const service = await setup();

      spies.create.mockResolvedValue(
        created({
          item: commentFixture({ authorId: 'user-1', body: 'oi @{user-2}', mentions: ['user-2'] }),
          occurrenceOwnerId: 'user-2',
        }),
      );
      const result = await service.create('user-1', 'task-1', '2026-12-23', 'oi @{user-2}');
      const push = spies.fold.mock.calls[0][0];

      expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
      expect(spies.create.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          body: 'oi @{user-2}',
          dueDate: '2026-12-23',
          today: '2026-12-23',
        }),
      );
      expect(push.recipients).toEqual([
        expect.objectContaining({ disabled: false, mentioned: true }),
      ]);
      expect(push.recipients[0].preferences.userId).toBe('user-2');
      expect(push.excerpt).toBe('oi @Ana');
      expect(push.actorName).toBe('Zed Me');
      expect(push.familyId).toBe(F1);
      expect(result.item).toMatchObject({
        author: { id: 'user-1', name: 'Zed Me' },
        canEdit: true,
      });
    });

    it('SHOULD push only to the owner when nobody is mentioned, AND to nobody in a personal routine', async () => {
      const service = await setup();

      spies.create.mockResolvedValue(created({ occurrenceOwnerId: 'user-2' }));
      await service.create('user-1', 'task-1', '2026-12-23', 'Acabou');

      expect(spies.fold.mock.calls[0][0].recipients).toEqual([
        expect.objectContaining({ mentioned: false }),
      ]);

      spies.fold.mockClear();
      spies.create.mockResolvedValue(
        created({ acceptedMemberIds: [], occurrenceOwnerId: 'user-1', routine: routineFixture() }),
      );
      await service.create('user-1', 'task-1', '2026-12-23', 'Anotação');

      expect(spies.fold).not.toHaveBeenCalled();
    });

    it('SHOULD load the names of the tokens AND the members lazily for the use case', async () => {
      const service = await setup();

      spies.create.mockResolvedValue(created());
      await service.create('user-1', 'task-1', '2026-12-23', 'x');
      const input = spies.create.mock.calls[0][0];

      await expect(input.loadMemberIds(F1)).resolves.toEqual(['user-1', 'user-2']);
      await expect(input.loadNames(['user-2', 'ghost'])).resolves.toEqual({
        ghost: null,
        'user-2': 'Ana',
      });
    });
  });

  describe('update', () => {
    it('SHOULD notify only the members the edit mentions for the first time', async () => {
      const service = await setup();

      spies.update.mockResolvedValue({
        ...created({
          item: commentFixture({
            body: 'oi @{user-2}',
            editedAt: new Date(),
            mentions: ['user-2'],
          }),
          occurrenceOwnerId: 'user-2',
        }),
        addedMentions: ['user-2'],
      });
      const result = await service.update('user-1', 'comment-1', 'oi @{user-2}');
      const recipients = spies.fold.mock.calls[0][0].recipients;

      expect(recipients).toHaveLength(1);
      expect(recipients[0].mentioned).toBe(true);
      expect(result.item.editedAt).toBeDefined();
    });

    it('SHOULD push nothing when the edit adds no mention (the owner heard the first text)', async () => {
      const service = await setup();

      spies.update.mockResolvedValue({
        ...created({ occurrenceOwnerId: 'user-2' }),
        addedMentions: [],
      });
      await service.update('user-1', 'comment-1', 'novo');

      expect(spies.fold).not.toHaveBeenCalled();
    });
  });

  describe('remove AND markRead', () => {
    it('SHOULD delete the comment AND drop it from the pending notices in ONE transaction', async () => {
      const service = await setup();

      await service.remove('user-1', 'comment-1');

      expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
      expect(spies.remove.mock.calls[0][0]).toMatchObject({
        commentId: 'comment-1',
        userId: 'user-1',
      });
      expect(spies.removeFromNotices).toHaveBeenCalledWith({
        commentId: 'comment-1',
        now: expect.any(Date),
      });
    });

    it('SHOULD pass the read instant as a date', async () => {
      const service = await setup();

      await service.markRead('user-1', 'task-1', '2026-12-23', '2026-12-23T12:00:00.000Z');

      expect(spies.read.mock.calls[0][0]).toMatchObject({
        dueDate: '2026-12-23',
        lastReadAt: new Date('2026-12-23T12:00:00.000Z'),
        taskId: 'task-1',
      });
    });
  });

  describe('thread', () => {
    it('SHOULD answer the occurrence, the members for the picker AND the names of former members', async () => {
      const service = await setup();

      spies.thread.mockResolvedValue({
        commentable: true,
        floatingOpenDate: null,
        items: [
          {
            ...commentFixture({ authorId: 'user-2', body: 'oi @{user-9}', mentions: ['user-9'] }),
            canEdit: false,
            unread: true,
          },
        ],
        lastReadAt: null,
        mark: markFixture({
          doneById: 'user-2',
          dueDate: '2026-12-23',
          markedById: 'user-1',
          note: 'feito',
          status: RoutineMarkStatus.DONE,
        }),
        occurrenceOwnerId: 'user-2',
        readOnly: false,
        routine: family,
        task,
      });
      const thread = await service.thread('user-1', 'task-1', '2026-12-23');

      expect(thread.occurrence).toMatchObject({
        doneBy: { id: 'user-2', name: 'Ana' },
        dueDate: '2026-12-23',
        markNote: { by: { id: 'user-1', name: 'Zed Me' }, text: 'feito' },
        ownerType: 'FAMILY',
        ownerUserId: 'user-2',
        readOnly: false,
        routineName: 'House',
        state: 'DONE',
        taskName: 'Take out the trash',
        time: '20:00',
      });
      expect(thread.members).toEqual([
        { id: 'user-1', name: 'Zed Me' },
        { id: 'user-2', name: 'Ana' },
      ]);
      expect(thread.names).toEqual({ 'user-9': null });
      expect(thread.items[0]).toMatchObject({ canEdit: false, unread: true });
    });

    it('SHOULD leave the members out of a personal routine', async () => {
      const service = await setup();

      spies.thread.mockResolvedValue({
        commentable: true,
        floatingOpenDate: null,
        items: [],
        lastReadAt: null,
        mark: null,
        occurrenceOwnerId: null,
        readOnly: false,
        routine: routineFixture(),
        task,
      });
      const thread = await service.thread('user-1', 'task-1', '2026-12-23');

      expect(thread.members).toBeUndefined();
      expect(thread.names).toBeUndefined();
      expect(spies.members).not.toHaveBeenCalled();
    });
  });

  describe('counts', () => {
    it('SHOULD ask the use cases for the pairs AND the routines once', async () => {
      const service = await setup();

      spies.counts.mockResolvedValue(new Map());
      spies.totals.mockResolvedValue(new Map());
      await service.occurrenceCounts('user-1', [
        { dueDate: '2026-12-23', personal: true, taskId: 't1' },
        { dueDate: '2026-12-24', personal: false, taskId: 't2' },
      ]);
      await service.routineTotals(['r1']);

      expect(spies.counts).toHaveBeenCalledWith({
        pairs: [
          { dueDate: '2026-12-23', taskId: 't1' },
          { dueDate: '2026-12-24', taskId: 't2' },
        ],
        personalTaskIds: ['t1'],
        viewerId: 'user-1',
      });
      expect(spies.totals).toHaveBeenCalledWith({ routineIds: ['r1'] });
    });
  });

  describe('notifyMarkComment', () => {
    it('SHOULD push the comment of a mark to the owner of the occurrence', async () => {
      const service = await setup();

      await service.notifyMarkComment({
        actorId: 'user-1',
        comment: commentFixture({ authorId: 'user-1' }),
        occurrenceOwnerId: 'user-2',
        routine: { owner: OwnerType.FAMILY, ownerId: F1 },
        taskName: 'Lixo',
      });

      expect(spies.fold.mock.calls[0][0].recipients[0].preferences.userId).toBe('user-2');
    });
  });
});
