import { Test } from '@nestjs/testing';

import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { CreateEventNoticesUseCase } from '@notification/application/use-case/CreateEventNoticesUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { ArchiveRoutineRewardUseCase } from '@routine/application/use-case/ArchiveRoutineRewardUseCase';
import { CancelRedemptionUseCase } from '@routine/application/use-case/CancelRedemptionUseCase';
import { ClearRoutinePointsGoalUseCase } from '@routine/application/use-case/ClearRoutinePointsGoalUseCase';
import { ConfirmRedemptionUseCase } from '@routine/application/use-case/ConfirmRedemptionUseCase';
import { CreateRoutineRewardUseCase } from '@routine/application/use-case/CreateRoutineRewardUseCase';
import { GetRoutinePointsLedgerUseCase } from '@routine/application/use-case/GetRoutinePointsLedgerUseCase';
import { GetRoutinePointsUseCase } from '@routine/application/use-case/GetRoutinePointsUseCase';
import { RefuseRedemptionUseCase } from '@routine/application/use-case/RefuseRedemptionUseCase';
import { RequestRedemptionUseCase } from '@routine/application/use-case/RequestRedemptionUseCase';
import { SetRoutinePointsEnabledUseCase } from '@routine/application/use-case/SetRoutinePointsEnabledUseCase';
import { SetRoutinePointsGoalUseCase } from '@routine/application/use-case/SetRoutinePointsGoalUseCase';
import { UpdateRoutineRewardUseCase } from '@routine/application/use-case/UpdateRoutineRewardUseCase';
import {
  redemptionFixture,
  rewardFixture,
} from '@routine/domain/entity/mocks/routinePoints.fixture';
import { RoutineRedemptionStatus } from '@routine/domain/enum';
import { Database } from '@shared/infra/db/Database';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const F1 = '11111111-1111-4111-8111-111111111111';
const spies = {
  access: jest.fn(),
  archive: jest.fn(),
  cancel: jest.fn(),
  clearGoal: jest.fn(),
  clock: jest.fn(),
  confirm: jest.fn(),
  createEvents: jest.fn(),
  createReward: jest.fn(),
  enabled: jest.fn(),
  ledger: jest.fn(),
  members: jest.fn(),
  notificationUsers: jest.fn(),
  overview: jest.fn(),
  refuse: jest.fn(),
  request: jest.fn(),
  runInTransaction: jest.fn(),
  setGoal: jest.fn(),
  updateReward: jest.fn(),
  users: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { owner: 'FAMILY', ownerId: F1 },
];
function member(userId: string, status = 'JOINED') {
  return { status, userId };
}
function overviewData(overrides: Record<string, unknown> = {}) {
  return {
    enabled: true,
    enabledAt: new Date('2026-12-01T12:00:00.000Z'),
    familyId: F1,
    goal: {
      earned: 1240,
      months: [{ earned: 1380, month: '2026-10' }],
      points: 1500,
      reached: false,
      reward: 'Dinner out',
      updatedById: 'user-2',
    },
    members: [
      { available: 515, balance: 515, earnedThisMonth: 560, reserved: 0, userId: 'user-3' },
      { available: 220, balance: 340, earnedThisMonth: 420, reserved: 120, userId: 'user-2' },
      { available: 1, balance: 1, earnedThisMonth: 0, reserved: 0, userId: 'user-1' },
    ],
    readOnly: false,
    requests: [
      {
        ...redemptionFixture({ requestedById: 'user-2', requestedByName: 'Ana' }),
        canCancel: false,
        canConfirm: true,
      },
    ],
    rewards: [rewardFixture({ description: 'Tasty' })],
    settings: null,
    today: '2026-12-24',
    ...overrides,
  };
}
function preferences(userId: string, disabledTypes: string[] = []) {
  return {
    disabledFamilyIds: new Set<string>(),
    preferences: {
      disabledTypes,
      locale: 'en-US',
      quietEndMinute: 0,
      quietStartMinute: 0,
      timeZone: 'America/Sao_Paulo',
      userId,
    },
  };
}
async function setup(): Promise<RoutinePointsService> {
  jest.resetAllMocks();
  spies.access.mockResolvedValue({ accessibleOwners: owners, familyNames: new Map() });
  spies.clock.mockResolvedValue({
    minutes: 600,
    timeZone: 'America/Sao_Paulo',
    today: '2026-12-24',
  });
  spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
  spies.members.mockResolvedValue([
    member('user-1'),
    member('user-2'),
    member('user-3'),
    member('user-4', 'PENDING'),
  ]);
  spies.users.mockResolvedValue([
    { id: 'user-1', name: 'Zed Me' },
    { id: 'user-2', name: 'Ana' },
    { id: 'user-3', name: 'Bia' },
  ]);
  spies.notificationUsers.mockImplementation(async ({ userIds }: { userIds: string[] }) =>
    userIds.map((id) => preferences(id)),
  );

  const module = await Test.createTestingModule({
    providers: [
      RoutinePointsService,
      {
        provide: RoutineContextService,
        useValue: { access: spies.access, clock: spies.clock },
      },
      { provide: Database, useValue: { runInTransaction: spies.runInTransaction } },
      { provide: GetFamilyMembersUseCase, useValue: { execute: spies.members } },
      { provide: FindUsersByIdsUseCase, useValue: { execute: spies.users } },
      { provide: FindNotificationUsersUseCase, useValue: { execute: spies.notificationUsers } },
      { provide: CreateEventNoticesUseCase, useValue: { execute: spies.createEvents } },
      { provide: GetRoutinePointsUseCase, useValue: { execute: spies.overview } },
      { provide: GetRoutinePointsLedgerUseCase, useValue: { execute: spies.ledger } },
      { provide: SetRoutinePointsEnabledUseCase, useValue: { execute: spies.enabled } },
      { provide: SetRoutinePointsGoalUseCase, useValue: { execute: spies.setGoal } },
      { provide: ClearRoutinePointsGoalUseCase, useValue: { execute: spies.clearGoal } },
      { provide: CreateRoutineRewardUseCase, useValue: { execute: spies.createReward } },
      { provide: UpdateRoutineRewardUseCase, useValue: { execute: spies.updateReward } },
      { provide: ArchiveRoutineRewardUseCase, useValue: { execute: spies.archive } },
      { provide: RequestRedemptionUseCase, useValue: { execute: spies.request } },
      { provide: ConfirmRedemptionUseCase, useValue: { execute: spies.confirm } },
      { provide: RefuseRedemptionUseCase, useValue: { execute: spies.refuse } },
      { provide: CancelRedemptionUseCase, useValue: { execute: spies.cancel } },
    ],
  }).compile();

  return module.get(RoutinePointsService);
}

describe('RoutinePointsService', () => {
  describe('overview', () => {
    it('SHOULD list the accepted members with the viewer first AND the others alphabetical, never by points', async () => {
      const service = await setup();

      spies.overview.mockResolvedValue(overviewData());

      const result = await service.overview('user-1', F1);

      expect(result.members?.map((row) => [row.userId, row.name, row.isMe])).toEqual([
        ['user-1', 'Zed Me', true],
        ['user-2', 'Ana', false],
        ['user-3', 'Bia', false],
      ]);
      expect(spies.overview).toHaveBeenCalledWith(
        expect.objectContaining({
          familyId: F1,
          memberIds: ['user-1', 'user-2', 'user-3'],
          today: '2026-12-24',
        }),
      );
      expect(result.goal).toMatchObject({ points: 1500, reached: false, updatedByName: 'Ana' });
      expect(result.requests?.[0]).toMatchObject({
        canConfirm: true,
        requestedBy: { id: 'user-2', name: 'Ana' },
        rewardName: 'Breakfast in bed',
      });
      expect(result.rewards?.[0]).toEqual({
        description: 'Tasty',
        id: 'w-1',
        name: 'Breakfast in bed',
        points: 120,
      });
      expect(result.pointsByWeight).toEqual({ '1': 5, '2': 10, '3': 20, '4': 35, '5': 50 });
    });

    it('SHOULD answer only the switch state WHEN points are off', async () => {
      const service = await setup();

      spies.overview.mockResolvedValue(
        overviewData({
          enabled: false,
          enabledAt: null,
          goal: null,
          members: [],
          requests: [],
          rewards: [],
        }),
      );

      const result = await service.overview('user-1', F1);

      expect(Object.keys(result).sort()).toEqual([
        'enabled',
        'familyId',
        'pointsByWeight',
        'readOnly',
      ]);
    });

    it('SHOULD let the 404 of a family the caller is not a member of through', async () => {
      const service = await setup();

      spies.members.mockRejectedValue(new Error('404'));

      await expect(service.overview('user-1', F1)).rejects.toThrow('404');
      expect(spies.overview).not.toHaveBeenCalled();
    });
  });

  describe('request', () => {
    const result = { available: 100, item: redemptionFixture({ familyId: F1 }) };

    it('SHOULD notify every OTHER accepted member who left the type on, in the transaction of the write', async () => {
      const service = await setup();

      spies.request.mockResolvedValue(result);
      spies.notificationUsers.mockResolvedValue([
        preferences('user-2'),
        preferences('user-3', ['ROUTINE_POINTS']),
      ]);

      const response = await service.request('user-1', 'w-1', { note: 'please' });

      expect(response.available).toBe(100);
      expect(spies.notificationUsers).toHaveBeenCalledWith({ userIds: ['user-2', 'user-3'] });

      const { events } = spies.createEvents.mock.calls[0][0];

      expect(events).toHaveLength(1);
      expect(events[0].item).toMatchObject({
        module: 'ROUTINE',
        owner: 'FAMILY',
        ownerId: F1,
        route: `/routines/points?family=${F1}&request=q-1`,
        snapshot: {
          actorName: 'Zed Me',
          pointsEvent: 'REQUEST',
          pointsValue: 120,
          rewardName: 'Breakfast in bed',
        },
        sourceId: 'q-1:REQUEST',
        type: 'ROUTINE_POINTS',
        userIds: ['user-2'],
      });
      expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    });

    it('SHOULD send nothing WHEN the family has a single accepted member OR the family switch is off', async () => {
      const service = await setup();

      spies.request.mockResolvedValue(result);
      spies.members.mockResolvedValue([member('user-1')]);
      await service.request('user-1', 'w-1', {});

      expect(spies.notificationUsers).not.toHaveBeenCalled();
      expect(spies.createEvents).not.toHaveBeenCalled();

      spies.members.mockResolvedValue([member('user-1'), member('user-2')]);
      spies.notificationUsers.mockResolvedValue([
        { ...preferences('user-2'), disabledFamilyIds: new Set([F1]) },
      ]);
      await service.request('user-1', 'w-1', {});

      expect(spies.createEvents.mock.calls[0][0].events).toEqual([]);
    });
  });

  describe('answers', () => {
    it('SHOULD tell the requester the reward was confirmed with the family ledger link', async () => {
      const service = await setup();

      spies.confirm.mockResolvedValue(
        redemptionFixture({
          familyId: F1,
          requestedById: 'user-2',
          status: RoutineRedemptionStatus.CONFIRMED,
        }),
      );

      const response = await service.confirm('user-1', 'q-1');

      expect(response.item.status).toBe('CONFIRMED');

      const { item } = spies.createEvents.mock.calls[0][0].events[0];

      expect(item).toMatchObject({
        route: `/routines/points/ledger?family=${F1}`,
        snapshot: { actorName: 'Zed Me', pointsEvent: 'CONFIRMED' },
        userIds: ['user-2'],
      });
      expect(spies.confirm).toHaveBeenCalledWith(
        expect.objectContaining({ resolverName: 'Zed Me' }),
      );
    });

    it('SHOULD carry the refuse reason to the requester', async () => {
      const service = await setup();

      spies.refuse.mockResolvedValue(
        redemptionFixture({
          familyId: F1,
          refuseReason: 'not today',
          requestedById: 'user-2',
          status: RoutineRedemptionStatus.REFUSED,
        }),
      );
      await service.refuse('user-1', 'q-1', { reason: 'not today' });

      expect(spies.refuse).toHaveBeenCalledWith(expect.objectContaining({ reason: 'not today' }));
      expect(spies.createEvents.mock.calls[0][0].events[0].item.snapshot).toMatchObject({
        pointsEvent: 'REFUSED',
        refuseReason: 'not today',
      });
    });

    it('SHOULD NOT notify anybody for a cancel', async () => {
      const service = await setup();

      spies.cancel.mockResolvedValue(
        redemptionFixture({ status: RoutineRedemptionStatus.CANCELLED }),
      );

      expect((await service.cancel('user-1', 'q-1')).item.status).toBe('CANCELLED');
      expect(spies.createEvents).not.toHaveBeenCalled();
    });
  });

  describe('goal', () => {
    const goalReached = {
      earned: 1500,
      familyId: F1,
      goalPoints: 1500,
      month: '2026-12',
      reward: 'Dinner out',
    };

    it('SHOULD notify every accepted member of the goal with the once-per-month source', async () => {
      const service = await setup();

      await service.notifyGoalReached('user-1', goalReached, new Date('2026-12-24T12:00:00.000Z'));

      const { events } = spies.createEvents.mock.calls[0][0];

      expect(events.map((event: { item: { userIds: string[] } }) => event.item.userIds[0])).toEqual(
        ['user-1', 'user-2', 'user-3'],
      );
      expect(events[0].item).toMatchObject({
        dueDate: '2026-12-01',
        route: `/routines/points?family=${F1}`,
        snapshot: {
          goalMonth: '2026-12',
          pointsEvent: 'GOAL_REACHED',
          pointsValue: 1500,
          rewardName: 'Dinner out',
        },
        sourceId: `GOAL:${F1}`,
      });
    });

    it('SHOULD push WHEN setting a goal the month already met AND answer the goal of the overview', async () => {
      const service = await setup();

      spies.setGoal.mockResolvedValue({ goalReached, settings: {} });
      spies.overview.mockResolvedValue(overviewData());

      const response = await service.setGoal('user-1', {
        familyId: F1,
        points: 1500,
        reward: 'Dinner out',
      });

      expect(spies.createEvents).toHaveBeenCalledTimes(1);
      expect(response.goal).toMatchObject({ earned: 1240, points: 1500 });
    });

    it('SHOULD NOT push WHEN the goal write did not cross it', async () => {
      const service = await setup();

      spies.setGoal.mockResolvedValue({ settings: {} });
      spies.overview.mockResolvedValue(overviewData());
      await service.setGoal('user-1', { familyId: F1, points: 1500, reward: 'Dinner out' });

      expect(spies.createEvents).not.toHaveBeenCalled();
    });
  });

  describe('plain writes', () => {
    it('SHOULD run the switch, rewards, goal clear AND ledger through their use cases', async () => {
      const service = await setup();

      spies.overview.mockResolvedValue(overviewData());
      await service.setEnabled('user-1', { enabled: true, familyId: F1 });

      expect(spies.enabled).toHaveBeenCalledWith({
        accessibleOwners: owners,
        enabled: true,
        familyId: F1,
        userId: 'user-1',
      });

      spies.createReward.mockResolvedValue(rewardFixture());
      spies.updateReward.mockResolvedValue(rewardFixture({ points: 5 }));

      expect(
        (await service.createReward('user-1', { familyId: F1, name: 'M', points: 3 })).item.id,
      ).toBe('w-1');
      expect((await service.updateReward('user-1', 'w-1', { points: 5 })).item.points).toBe(5);

      await service.archiveReward('user-1', 'w-1');
      await service.clearGoal('user-1', F1);

      expect(spies.archive).toHaveBeenCalledWith({
        accessibleOwners: owners,
        id: 'w-1',
        userId: 'user-1',
      });
      expect(spies.clearGoal).toHaveBeenCalledWith({
        accessibleOwners: owners,
        familyId: F1,
        userId: 'user-1',
      });

      spies.ledger.mockResolvedValue({
        items: [
          {
            coveredUserName: 'Ana',
            date: '2026-12-24',
            id: 'm1',
            kind: 'EARNED',
            points: 35,
            routineName: 'House',
            taskId: 't1',
            taskName: 'Bath',
            weight: 4,
          },
          {
            date: '2026-12-23',
            id: 'q1',
            kind: 'REDEMPTION',
            points: 30,
            rewardName: 'Movie',
            status: 'CONFIRMED',
          },
        ],
        nextCursor: 'c',
        summary: { earned: 35, reserved: 0, spent: 30 },
      });

      const ledger = await service.ledger('user-1', { familyId: F1, month: '2026-12' });

      expect(ledger).toMatchObject({ nextCursor: 'c', summary: { earned: 35 } });
      expect(ledger.items[0]).toMatchObject({ coveredUserName: 'Ana', kind: 'EARNED', weight: 4 });
      expect(ledger.items[1]).toEqual({
        date: '2026-12-23',
        kind: 'REDEMPTION',
        points: 30,
        rewardName: 'Movie',
        status: 'CONFIRMED',
      });
    });
  });
});
