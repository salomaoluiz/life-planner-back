import { Injectable } from '@nestjs/common';

import {
  BalanceApiType,
  DayApiType,
  MarkItemApiType,
  OccurrenceApiType,
  RoutineApiType,
  RoutineDetailApiType,
  RoutineItemApiType,
  RoutinesApiType,
  TaskApiType,
  TaskItemApiType,
} from '@api/routine/v1/dto/routine.dto';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineSummaryView } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { OccurrenceData } from '@routine/domain/service/DayOccurrences';
import { clockIn, LocalClock, resolveTimeZone } from '@routine/domain/service/LocalDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type Body = Record<string, unknown>;

function toMarkOutput(mark: null | RoutineTaskMarkEntity): OccurrenceApiType['mark'] {
  return mark
    ? {
        doneById: mark.doneById,
        doneOn: mark.doneOn,
        id: mark.id,
        markedAt: mark.markedAt.toISOString(),
        markedById: mark.markedById,
        skipReason: mark.skipReason,
        skipReasonKey: mark.skipReasonKey,
        status: mark.status,
        turnUserId: mark.turnUserId,
        weight: mark.weight,
      }
    : null;
}
function toOccurrenceOutput(occurrence: OccurrenceData): OccurrenceApiType {
  const { task } = occurrence;

  return {
    dueDate: occurrence.dueDate,
    mark: toMarkOutput(occurrence.mark),
    routineId: task.routineId,
    state: occurrence.state,
    task: {
      assigneeIds: task.assigneeIds,
      assignmentMode: task.assignmentMode,
      frequencyKind: task.frequency.kind,
      name: task.name,
      rotationNext: occurrence.rotationNext,
      rotationUnit: task.rotation ? task.rotation.unit : null,
      time: task.time,
    },
    taskId: task.id,
    turnUserId: occurrence.turnUserId,
    week: occurrence.week,
  };
}
function toRoutineOutput(
  routine: RoutineSummaryView,
  familyNames: Map<string, string>,
): RoutineApiType {
  return {
    archivedAt: routine.archivedAt ? routine.archivedAt.toISOString() : null,
    assigneeIds: routine.assigneeIds,
    color: routine.color,
    description: routine.description,
    icon: routine.icon,
    id: routine.id,
    name: routine.name,
    owner: {
      id: routine.ownerId,
      name: routine.owner === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
      type: routine.owner,
    },
    readOnly: routine.readOnly,
    taskCount: routine.taskCount,
    taskPreview: routine.taskPreview,
  };
}
function toTaskOutput(task: RoutineTaskEntity): TaskApiType {
  return {
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    assigneeIds: task.assigneeIds,
    assignmentMode: task.assignmentMode,
    endDate: task.endDate,
    frequency: task.frequency,
    id: task.id,
    name: task.name,
    notes: task.notes,
    rotation: task.rotation
      ? {
          anchorDate: task.rotation.anchorDate,
          anchorPosition: task.rotation.anchorPosition,
          memberIds: task.rotation.memberIds,
          unit: task.rotation.unit,
        }
      : null,
    routineId: task.routineId,
    startDate: task.startDate,
    time: task.time,
    weight: task.weight,
  };
}

// Spec 173: the API only resolves who the caller is, which owners they read, who is in a family and the icon catalog;
// the rules live in the use cases.
@Injectable()
export class RoutineService {
  constructor(
    private readonly listRoutinesUseCase: ListRoutinesUseCase,
    private readonly getRoutineByIdUseCase: GetRoutineByIdUseCase,
    private readonly createRoutineUseCase: CreateRoutineUseCase,
    private readonly updateRoutineUseCase: UpdateRoutineUseCase,
    private readonly deleteRoutineUseCase: DeleteRoutineUseCase,
    private readonly createRoutineTaskUseCase: CreateRoutineTaskUseCase,
    private readonly updateRoutineTaskUseCase: UpdateRoutineTaskUseCase,
    private readonly deleteRoutineTaskUseCase: DeleteRoutineTaskUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
    private readonly getRoutineDayUseCase: GetRoutineDayUseCase,
    private readonly setTaskMarkUseCase: SetTaskMarkUseCase,
    private readonly deleteTaskMarkUseCase: DeleteTaskMarkUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly getRoutineBalanceUseCase: GetRoutineBalanceUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
  ) {}

  // Spec 176: the weekly load of one family; member names come from the user records (id and name only, never the e-mail).
  async balance(
    userId: string,
    query: { familyId: string; week?: string },
  ): Promise<BalanceApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const memberIds = await this.memberUserIds(userId, query.familyId);
    const users = await this.findUsersByIdsUseCase.execute({ ids: memberIds });
    const names = new Map(users.map((user) => [user.id, user.name]));

    return this.getRoutineBalanceUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      familyId: query.familyId,
      members: memberIds.map((id) => ({ name: names.get(id) ?? '', userId: id })),
      userId,
      week: query.week,
    });
  }

  async create(userId: string, body: Body): Promise<RoutineItemApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const routine = await this.createRoutineUseCase.execute({
      ...body,
      accessibleOwners,
      iconCatalog: await this.iconCatalog(body.icon),
      userId,
    } as never);

    return { item: toRoutineOutput(routine, familyNames) };
  }

  async createTask(userId: string, routineId: string, body: Body): Promise<TaskItemApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const task = await this.createRoutineTaskUseCase.execute({
      ...body,
      accessibleOwners,
      clock: { minutes, today },
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      routineId,
      userId,
    } as never);

    return { item: toTaskOutput(task) };
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.deleteRoutineUseCase.execute({
      accessibleOwners: (await this.access(userId)).accessibleOwners,
      id,
    });
  }

  async deleteMark(userId: string, taskId: string, dueDate: string): Promise<void> {
    await this.deleteTaskMarkUseCase.execute({
      accessibleOwners: (await this.access(userId)).accessibleOwners,
      dueDate,
      taskId,
    });
  }

  async deleteTask(userId: string, taskId: string): Promise<void> {
    await this.deleteRoutineTaskUseCase.execute({
      accessibleOwners: (await this.access(userId)).accessibleOwners,
      taskId,
    });
  }

  // Spec 174 FR 6-8: the day of the user (today by default) in their time zone.
  async day(userId: string, query: { date?: string; ownerId?: string }): Promise<DayApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const day = await this.getRoutineDayUseCase.execute({ ...query, accessibleOwners, clock });
    const routines: DayApiType['routines'] = {};

    for (const [id, routine] of day.routines) {
      routines[id] = {
        color: routine.color,
        icon: routine.icon,
        name: routine.name,
        owner: {
          id: routine.ownerId,
          name:
            routine.ownerType === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
          type: routine.ownerType,
        },
        readOnly: routine.readOnly,
      };
    }

    return {
      date: day.date,
      items: day.items.map(toOccurrenceOutput),
      previous: day.previous.map(toOccurrenceOutput),
      routines,
      summary: day.summary,
      timeZone,
      today: clock.today,
      upcoming: day.upcoming.map(toOccurrenceOutput),
      weekGoals: day.weekGoals.map(toOccurrenceOutput),
    };
  }

  async get(userId: string, id: string): Promise<RoutineDetailApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const detail = await this.getRoutineByIdUseCase.execute({ accessibleOwners, id });

    return {
      archivedTasks: detail.archivedTasks.map((task) => ({
        archivedAt: task.archivedAt.toISOString(),
        id: task.id,
        name: task.name,
      })),
      item: { ...toRoutineOutput(detail.item, familyNames), markCount: detail.item.markCount },
      tasks: detail.tasks.map((task) => ({ ...toTaskOutput(task), markCount: task.markCount })),
    };
  }

  async list(
    userId: string,
    query: { archived: boolean; cursor?: string; ownerId?: string },
  ): Promise<RoutinesApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const page = await this.listRoutinesUseCase.execute({ ...query, accessibleOwners });

    return {
      counts: page.counts,
      items: page.items.map((routine) => toRoutineOutput(routine, familyNames)),
      nextCursor: page.nextCursor,
    };
  }

  async setMark(
    userId: string,
    taskId: string,
    dueDate: string,
    body: Body,
  ): Promise<MarkItemApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const occurrence = await this.setTaskMarkUseCase.execute({
      ...body,
      accessibleOwners,
      clock: { minutes, today },
      dueDate,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      taskId,
      userId,
    } as never);

    return { item: toOccurrenceOutput(occurrence) };
  }

  async update(userId: string, id: string, body: Body): Promise<RoutineItemApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const routine = await this.updateRoutineUseCase.execute({
      ...body,
      accessibleOwners,
      iconCatalog: await this.iconCatalog(body.icon),
      id,
      userId,
    } as never);

    return { item: toRoutineOutput(routine, familyNames) };
  }

  async updateTask(userId: string, taskId: string, body: Body): Promise<TaskItemApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const task = await this.updateRoutineTaskUseCase.execute({
      ...body,
      accessibleOwners,
      clock: { minutes, today },
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      taskId,
      userId,
    } as never);

    return { item: toTaskOutput(task) };
  }

  // Resolved on every request: the caller plus every family they belong to (archived ones included, read only).
  private async access(
    userId: string,
  ): Promise<{ accessibleOwners: OwnerAccess[]; familyNames: Map<string, string> }> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return {
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: userId },
        ...families.map(({ archived, familyId }) => ({
          archived,
          owner: OwnerType.FAMILY,
          ownerId: familyId,
        })),
      ],
      familyNames: new Map(families.map(({ familyId, name }) => [familyId, name])),
    };
  }

  // Spec 174 FR 6: "today" and the minute of the day follow the time zone of the user's preferences.
  private async clock(userId: string): Promise<{ timeZone: string } & LocalClock> {
    const { preferences } = await this.getNotificationPreferencesUseCase.execute({ userId });
    const timeZone = resolveTimeZone(preferences.timeZone);

    return { ...clockIn(timeZone, new Date()), timeZone };
  }

  // FR 1: an icon is checked against the shared catalog only when the request sends one.
  private async iconCatalog(icon: unknown): Promise<string[] | undefined> {
    if (typeof icon !== 'string') {
      return undefined;
    }

    const icons = await this.getCategoryIconsUseCase.execute({});

    return icons.map((entry) => entry.name);
  }

  // Section 4: the accepted members of the family; an unreadable family has none.
  private async memberUserIds(userId: string, familyId: string): Promise<string[]> {
    try {
      const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

      return members.flatMap((member) =>
        member.status === FamilyMemberStatus.JOINED && member.userId ? [member.userId] : [],
      );
    } catch {
      return [];
    }
  }
}
