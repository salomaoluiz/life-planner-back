import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { goalColumns } from '@routine/data/datasource/mapper/RoutineGoalMapper';
import {
  frequencyColumns,
  timeColumns,
  toDay,
} from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  ArchivedTaskRow,
  IRoutineDatasource,
  RoutineCountRow,
  RoutineListQuery,
  RoutineListRow,
  RoutineLookupsRow,
  RoutineRow,
  RoutineSummaryRow,
  RoutineTaskRow,
  RoutineWithTasksRow,
  TASK_INCLUDE,
} from '@routine/data/repository/datasource/IRoutineDatasource';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineAssignmentMode, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  RoomMoveStep,
  RoutineRotationWrite,
  RoutineTaskUpdate,
  RoutineTaskWrite,
  RoutineUpdate,
  RoutineWrite,
} from '@routine/domain/repository';
import { RotationOutcome } from '@routine/domain/service/RotationRules';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { Database } from '@shared/infra/db/Database';

function ownersSql(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Prisma.Sql {
  return Prisma.join(
    owners.map(
      (access) =>
        Prisma.sql`(r."owner" = ${access.owner}::"OwnerType" AND r."owner_id" = ${access.ownerId})`,
    ),
    ' OR ',
  );
}
// A concurrent write that slips past the name check hits the partial unique index.
function memberRows(memberIds: string[]): { position: number; user_id: string }[] {
  return memberIds.map((user_id, position) => ({ position, user_id }));
}
// Spec 176: the row is locked, then the stored assignees must equal what the client saw (and the task must not be a rotation).
async function assertAssignees(
  tx: Prisma.TransactionClient,
  taskId: string,
  expected: string[],
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "routine_tasks" WHERE "id" = ${taskId} FOR UPDATE`;

  const current = await tx.routineTask.findUnique({
    select: { assignees: { select: { user_id: true } }, assignment_mode: true },
    where: { id: taskId },
  });
  const stored = (current?.assignees ?? []).map((assignee) => assignee.user_id);
  const same =
    current?.assignment_mode === RoutineAssignmentMode.ASSIGNEES &&
    stored.length === new Set(expected).size &&
    expected.every((userId) => stored.includes(userId));

  if (!same) {
    throw new RoutineError(
      RoutineErrorCode.TASK_ASSIGNEES_CHANGED,
      'The assignees of the task changed',
    );
  }
}
function nameTaken(error: unknown, code: RoutineErrorCode): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new RoutineError(code, 'The name is already in use');
  }

  return error;
}
// Spec 185: the rooms the batch asks for (`newRoom`), created last in the order of the owner in ONE insert; returns the ids by name key.
async function createBatchRooms(
  tx: Prisma.TransactionClient,
  owner: { owner: OwnerType; ownerId: string } | undefined,
  tasks: RoutineTaskWrite[],
): Promise<Map<string, string>> {
  const wanted = new Map<string, { color: string; icon: string; name: string }>();

  for (const task of tasks) {
    if (task.newRoom && !wanted.has(nameKey(task.newRoom.name))) {
      wanted.set(nameKey(task.newRoom.name), task.newRoom);
    }
  }

  if (wanted.size === 0) {
    return new Map();
  }

  if (!owner) {
    throw new Error('The routine was not found to create its rooms');
  }

  const last = await tx.routineRoom.aggregate({
    _max: { position: true },
    where: { owner: owner.owner, owner_id: owner.ownerId },
  });
  const first = (last._max.position ?? -1) + 1;
  let created: { id: string; name: string }[];

  try {
    created = await tx.routineRoom.createManyAndReturn({
      data: [...wanted.values()].map((room, index) => ({
        color: room.color,
        icon: room.icon,
        name: room.name,
        owner: owner.owner,
        owner_id: owner.ownerId,
        position: first + index,
      })),
      select: { id: true, name: true },
    });
  } catch (error) {
    throw nameTaken(error, RoutineErrorCode.ROOM_NAME_TAKEN);
  }

  return new Map(created.map((room) => [nameKey(room.name), room.id]));
}
// One `createManyAndReturn` (no assignees, no rotation: the rows come back with empty relations).
async function insertTasks(
  tx: Prisma.TransactionClient,
  routineId: string,
  creatorId: string,
  tasks: RoutineTaskWrite[],
  owner: { owner: OwnerType; ownerId: string } | undefined,
): Promise<RoutineTaskRow[]> {
  if (tasks.length === 0) {
    return [];
  }

  try {
    const roomIds = await createBatchRooms(tx, owner, tasks);
    const rows = await tx.routineTask.createManyAndReturn({
      data: tasks.map(
        (write) =>
          ({
            ...taskData({
              ...write,
              ...(write.newRoom
                ? { roomId: roomIds.get(nameKey(write.newRoom.name)) ?? null }
                : {}),
            }),
            creator_id: creatorId,
            routine_id: routineId,
          }) as Prisma.RoutineTaskCreateManyInput,
      ),
    });

    return rows.map((row) => ({ ...row, assignees: [], rotation: null, stock_items: [] }));
  } catch (error) {
    throw nameTaken(error, RoutineErrorCode.TASK_NAME_TAKEN);
  }
}
function rotationCreate(
  rotation: RoutineRotationWrite,
): Prisma.RoutineTaskRotationCreateWithoutTaskInput {
  return {
    anchor_date: toDay(rotation.anchorDate),
    anchor_position: rotation.anchorPosition,
    members: { create: memberRows(rotation.memberIds) },
    unit: rotation.unit,
  };
}
function taskData(
  write: Partial<RoutineTaskWrite>,
): Omit<Prisma.RoutineTaskUncheckedUpdateInput, 'assignees' | 'rotation' | 'stock_items'> {
  return {
    ...(write.name === undefined ? {} : { name: write.name }),
    ...(write.notes === undefined ? {} : { notes: write.notes }),
    ...(write.frequency === undefined ? {} : frequencyColumns(write.frequency)),
    ...(write.startDate === undefined ? {} : { start_date: toDay(write.startDate) }),
    ...(write.endDate === undefined
      ? {}
      : { end_date: write.endDate === null ? null : toDay(write.endDate) }),
    ...(write.scheduleChangedOn === undefined
      ? {}
      : { schedule_changed_on: toDay(write.scheduleChangedOn) }),
    ...(write.time === undefined ? {} : timeColumns(write.time)),
    ...(write.weight === undefined ? {} : { weight: write.weight }),
    ...(write.goal === undefined ? {} : goalColumns(write.goal)),
    ...(write.roomId === undefined ? {} : { room_id: write.roomId }),
    ...(write.scheduleMode === undefined ? {} : { schedule_mode: write.scheduleMode }),
    ...(write.lastDoneBefore === undefined
      ? {}
      : { last_done_before: write.lastDoneBefore === null ? null : toDay(write.lastDoneBefore) }),
    ...(write.maintenance === undefined ? {} : { maintenance: write.maintenance }),
    ...(write.stockMode === undefined ? {} : { stock_mode: write.stockMode }),
    ...(write.rotation === undefined
      ? {}
      : {
          assignment_mode:
            write.rotation === null
              ? RoutineAssignmentMode.ASSIGNEES
              : RoutineAssignmentMode.ROTATION,
        }),
  };
}

// Spec 185: the tasks of the moved routine follow their rooms (one statement per old room), then any room still owned by another
// owner is cleared. A new room takes the position the caller computed; the unique name key answers a twin as P2002.
async function moveRooms(
  tx: Prisma.TransactionClient,
  input: { id: string; owner: OwnerType; ownerId: string; steps: RoomMoveStep[] },
): Promise<void> {
  for (const step of input.steps) {
    let target: null | string = null;

    if (step.to.kind === 'EXISTING') {
      target = step.to.roomId;
    } else if (step.to.kind === 'CREATE') {
      const created = await tx.routineRoom.create({
        data: {
          color: step.to.room.color,
          icon: step.to.room.icon,
          name: step.to.room.name,
          owner: input.owner,
          owner_id: input.ownerId,
          position: step.to.room.position,
        },
      });

      target = created.id;
    }

    await tx.routineTask.updateMany({
      data: { room_id: target },
      where: { room_id: step.fromRoomId, routine_id: input.id },
    });
  }

  await tx.routineTask.updateMany({
    data: { room_id: null },
    where: {
      room: { OR: [{ owner: { not: input.owner } }, { owner_id: { not: input.ownerId } }] },
      routine_id: input.id,
    },
  });
}

@Injectable()
export class RoutineDatasource implements IRoutineDatasource {
  constructor(private readonly db: Database) {}

  async countActiveRoutines(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.routine.count({
      where: { archived_at: null, owner, owner_id: ownerId },
    });
  }

  async countActiveTasks(routineId: string): Promise<number> {
    return this.db.client.routineTask.count({
      where: { archived_at: null, routine_id: routineId },
    });
  }

  async countByOwners(
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
  ): Promise<RoutineCountRow[]> {
    return this.db.client.$queryRaw<RoutineCountRow[]>`
      SELECT (r."archived_at" IS NOT NULL) AS archived, count(*)::int AS count
      FROM "routines" r
      WHERE ${ownersSql(owners)}
      GROUP BY 1`;
  }

  async createRoutine(write: RoutineWrite, creatorId: string): Promise<RoutineRow> {
    try {
      return await this.db.client.routine.create({
        data: {
          color: write.color,
          creator_id: creatorId,
          description: write.description,
          icon: write.icon,
          name: write.name,
          owner: write.owner,
          owner_id: write.ownerId,
        },
      });
    } catch (error) {
      throw nameTaken(error, RoutineErrorCode.ROUTINE_NAME_TAKEN);
    }
  }

  // Spec 184: the routine and ALL its tasks in one transaction (ONE multi-row insert for the tasks).
  async createRoutineWithTasks(
    write: RoutineWrite,
    tasks: RoutineTaskWrite[],
    creatorId: string,
  ): Promise<{ routine: RoutineRow; tasks: RoutineTaskRow[] }> {
    return this.db.client.$transaction(async (tx) => {
      let routine: RoutineRow;

      try {
        routine = await tx.routine.create({
          data: {
            color: write.color,
            creator_id: creatorId,
            description: write.description,
            icon: write.icon,
            name: write.name,
            owner: write.owner,
            owner_id: write.ownerId,
          },
        });
      } catch (error) {
        throw nameTaken(error, RoutineErrorCode.ROUTINE_NAME_TAKEN);
      }

      return {
        routine,
        tasks: await insertTasks(tx, routine.id, creatorId, tasks, {
          owner: write.owner,
          ownerId: write.ownerId,
        }),
      };
    });
  }

  async createTask(
    routineId: string,
    write: RoutineTaskWrite,
    creatorId: string,
  ): Promise<RoutineTaskRow> {
    try {
      return await this.db.client.routineTask.create({
        data: {
          ...(taskData(write) as Prisma.RoutineTaskUncheckedCreateInput),
          assignees: { create: write.assigneeIds.map((user_id) => ({ user_id })) },
          creator_id: creatorId,
          ...(write.rotation ? { rotation: { create: rotationCreate(write.rotation) } } : {}),
          routine_id: routineId,
        },
        include: TASK_INCLUDE,
      });
    } catch (error) {
      throw nameTaken(error, RoutineErrorCode.TASK_NAME_TAKEN);
    }
  }

  // Spec 184: the routine row is locked FIRST (two simultaneous batches queue), the active names are read under the lock, `decide` may
  // throw (nothing is written) and ONE multi-row insert follows.
  async createTasksLocked(
    routineId: string,
    creatorId: string,
    decide: (current: { count: number; names: string[] }) => RoutineTaskWrite[],
  ): Promise<RoutineTaskRow[]> {
    return this.db.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ owner: OwnerType; owner_id: string }[]>`
        SELECT "owner", "owner_id" FROM "routines" WHERE "id" = ${routineId} FOR UPDATE`;

      const rows = await tx.$queryRaw<{ name: string }[]>`
        SELECT "name" FROM "routine_tasks"
        WHERE "routine_id" = ${routineId} AND "archived_at" IS NULL`;
      const names = rows.map((row) => row.name);
      const writes = decide({ count: names.length, names });

      return insertTasks(
        tx,
        routineId,
        creatorId,
        writes,
        locked[0] ? { owner: locked[0].owner, ownerId: locked[0].owner_id } : undefined,
      );
    });
  }

  async deleteAssigneesByMember(familyId: string, userId: string): Promise<number> {
    const result = await this.db.client.routineTaskAssignee.deleteMany({
      where: {
        task: { routine: { owner: 'FAMILY', owner_id: familyId } },
        user_id: userId,
      },
    });

    return result.count;
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.routine.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async deleteRoutine(id: string): Promise<number> {
    const tasks = await this.db.client.routineTask.count({ where: { routine_id: id } });

    await this.db.client.routine.delete({ where: { id } });

    return tasks;
  }

  async deleteTask(id: string): Promise<void> {
    await this.db.client.routineTask.delete({ where: { id } });
  }

  async existsRoutineName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    const rows = await this.db.client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "routines"
      WHERE "owner" = ${owner}::"OwnerType" AND "owner_id" = ${ownerId} AND "archived_at" IS NULL
        AND lower(immutable_unaccent("name")) = lower(immutable_unaccent(${name}::text))
        AND (${exceptId ?? null}::text IS NULL OR "id" <> ${exceptId ?? null}::text)
      LIMIT 1`;

    return rows.length > 0;
  }

  async existsTaskName(routineId: string, name: string, exceptId?: string): Promise<boolean> {
    const rows = await this.db.client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "routine_tasks"
      WHERE "routine_id" = ${routineId} AND "archived_at" IS NULL
        AND lower(immutable_unaccent("name")) = lower(immutable_unaccent(${name}::text))
        AND (${exceptId ?? null}::text IS NULL OR "id" <> ${exceptId ?? null}::text)
      LIMIT 1`;

    return rows.length > 0;
  }

  async findArchivedTasks(routineId: string, limit: number): Promise<ArchivedTaskRow[]> {
    const rows = await this.db.client.routineTask.findMany({
      orderBy: [{ archived_at: 'desc' }, { id: 'asc' }],
      select: {
        archived_at: true,
        day_period: true,
        end_date: true,
        frequency_interval: true,
        frequency_kind: true,
        frequency_unit: true,
        id: true,
        name: true,
        schedule_changed_on: true,
        start_date: true,
        time_kind: true,
        time_of_day: true,
        times_per_week: true,
        weekdays: true,
      },
      take: limit,
      where: { archived_at: { not: null }, routine_id: routineId },
    });

    return rows as ArchivedTaskRow[];
  }

  // Spec 187: ONE joined read; the tasks asked for are only returned under a routine the owners can read.
  async findLookups(params: {
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineIds: string[];
    taskIds: string[];
  }): Promise<RoutineLookupsRow[]> {
    return this.db.client.routine.findMany({
      orderBy: { id: 'asc' },
      relationLoadStrategy: 'join',
      select: {
        color: true,
        icon: true,
        id: true,
        name: true,
        tasks: {
          orderBy: { id: 'asc' },
          select: { id: true, name: true },
          where: { id: { in: params.taskIds } },
        },
      },
      where: {
        id: { in: params.routineIds },
        OR: params.owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
      },
    });
  }

  async findRoutineById(id: string): Promise<null | RoutineRow> {
    return this.db.client.routine.findUnique({ where: { id } });
  }

  // Spec 187: the routine and all its tasks (archived included) in ONE joined read.
  async findRoutineWithTasks(id: string): Promise<null | RoutineWithTasksRow> {
    return this.db.client.routine.findUnique({
      include: {
        tasks: { orderBy: { id: 'asc' }, select: { archived_at: true, id: true, name: true } },
      },
      relationLoadStrategy: 'join',
      where: { id },
    });
  }

  // One query for the task count, the first 3 names and the assignee union of every routine in `routineIds`.
  async findSummaries(routineIds: string[]): Promise<RoutineSummaryRow[]> {
    if (routineIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<RoutineSummaryRow[]>`
      SELECT r."id" AS routine_id,
        (SELECT count(*)::int FROM "routine_tasks" t
          WHERE t."routine_id" = r."id" AND t."archived_at" IS NULL) AS task_count,
        (SELECT coalesce(array_agg(n."name" ORDER BY n."sort_key", n."id"), '{}'::text[])
          FROM (SELECT t."name", t."id", lower(immutable_unaccent(t."name")) AS sort_key
            FROM "routine_tasks" t
            WHERE t."routine_id" = r."id" AND t."archived_at" IS NULL
            ORDER BY sort_key, t."id" LIMIT 3) n) AS task_preview,
        (SELECT coalesce(array_agg(DISTINCT u."user_id"), '{}'::text[])
          FROM (
            SELECT a."user_id" FROM "routine_task_assignees" a
              JOIN "routine_tasks" t ON t."id" = a."task_id"
              WHERE t."routine_id" = r."id" AND t."archived_at" IS NULL
            UNION
            SELECT m."user_id" FROM "routine_task_rotation_members" m
              JOIN "routine_tasks" t ON t."id" = m."task_id"
              WHERE t."routine_id" = r."id" AND t."archived_at" IS NULL) u) AS assignee_ids
      FROM "routines" r
      WHERE r."id" = ANY(${routineIds}::text[])`;
  }

  async findTaskById(taskId: string): Promise<null | RoutineTaskRow> {
    return this.db.client.routineTask.findUnique({
      include: TASK_INCLUDE,
      where: { id: taskId },
    });
  }

  async findTasksByRoutine(routineId: string, limit: number): Promise<RoutineTaskRow[]> {
    return this.db.client.routineTask.findMany({
      include: TASK_INCLUDE,
      take: limit,
      where: { archived_at: null, routine_id: routineId },
    });
  }

  // FR 20: ONE raw query for the page, ordered by `(lower(immutable_unaccent(name)), id)`.
  async listPage(query: RoutineListQuery): Promise<RoutineListRow[]> {
    const after = query.cursor
      ? Prisma.sql`AND (lower(immutable_unaccent(r."name")), r."id") > (${query.cursor.key}::text, ${query.cursor.id}::text)`
      : Prisma.empty;
    const archived = query.archived
      ? Prisma.sql`r."archived_at" IS NOT NULL`
      : Prisma.sql`r."archived_at" IS NULL`;

    return this.db.client.$queryRaw<RoutineListRow[]>`
      SELECT r.*, lower(immutable_unaccent(r."name")) AS sort_key
      FROM "routines" r
      WHERE (${ownersSql(query.owners)}) AND ${archived} ${after}
      ORDER BY sort_key, r."id"
      LIMIT ${query.limit}`;
  }

  async moveRoutine(
    id: string,
    owner: OwnerType,
    ownerId: string,
    assigneeUserId: string,
    rooms: RoomMoveStep[] = [],
  ): Promise<RoutineRow> {
    try {
      return await this.db.client.$transaction(async (tx) => {
        const routine = await tx.routine.update({
          data: { owner, owner_id: ownerId },
          where: { id },
        });
        const tasks = await tx.routineTask.findMany({
          select: { id: true },
          where: { routine_id: id },
        });
        const taskIds = tasks.map((task) => task.id);

        // A rotation only exists on family tasks: moving the routine ends it (the mover becomes the assignee).
        await tx.routineTaskRotation.deleteMany({ where: { task_id: { in: taskIds } } });
        await tx.routineTask.updateMany({
          data: { assignment_mode: RoutineAssignmentMode.ASSIGNEES },
          where: { id: { in: taskIds } },
        });
        await tx.routineTaskAssignee.deleteMany({ where: { task_id: { in: taskIds } } });
        await tx.routineTaskAssignee.createMany({
          data: taskIds.map((task_id) => ({ task_id, user_id: assigneeUserId })),
        });
        await moveRooms(tx, { id, owner, ownerId, steps: rooms });

        return routine;
      });
    } catch (error) {
      throw nameTaken(error, RoutineErrorCode.ROUTINE_NAME_TAKEN);
    }
  }

  // FR 14: the rotation tasks of the family that hold the user are locked, decided in memory and rewritten in ONE transaction.
  async reanchorRotationsOfMember(
    familyId: string,
    userId: string,
    decide: (row: RoutineTaskRow) => RotationOutcome,
  ): Promise<number> {
    return this.db.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT t."id" FROM "routine_tasks" t
          JOIN "routine_task_rotation_members" m ON m."task_id" = t."id"
          JOIN "routines" r ON r."id" = t."routine_id"
        WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = ${familyId} AND m."user_id" = ${userId}
        ORDER BY t."id"
        FOR UPDATE OF t`;

      if (locked.length === 0) {
        return 0;
      }

      const rows = await tx.routineTask.findMany({
        include: TASK_INCLUDE,
        orderBy: { id: 'asc' },
        where: { id: { in: locked.map((row) => row.id) } },
      });
      let changed = 0;

      for (const row of rows) {
        const outcome = decide(row);

        switch (outcome.kind) {
          case 'NONE':
            await tx.routineTaskRotation.deleteMany({ where: { task_id: row.id } });
            await tx.routineTask.update({
              data: { assignment_mode: RoutineAssignmentMode.ASSIGNEES },
              where: { id: row.id },
            });
            changed += 1;
            break;
          case 'ROTATION':
            await tx.routineTaskRotationMember.deleteMany({ where: { task_id: row.id } });
            await tx.routineTaskRotation.update({
              data: {
                anchor_date: toDay(outcome.anchorDate),
                anchor_position: outcome.anchorPosition,
                members: { create: memberRows(outcome.memberIds) },
                unit: outcome.unit,
              },
              where: { task_id: row.id },
            });
            changed += 1;
            break;
          case 'SINGLE':
            await tx.routineTaskRotation.deleteMany({ where: { task_id: row.id } });
            // Prisma runs a nested `deleteMany` after the `create`, which would drop the new row: delete first.
            await tx.routineTaskAssignee.deleteMany({ where: { task_id: row.id } });
            await tx.routineTask.update({
              data: {
                assignees: { create: [{ user_id: outcome.userId }] },
                assignment_mode: RoutineAssignmentMode.ASSIGNEES,
              },
              where: { id: row.id },
            });
            changed += 1;
            break;
          case 'UNCHANGED':
            break;
        }
      }

      return changed;
    });
  }

  async updateRoutine(id: string, update: RoutineUpdate): Promise<RoutineRow> {
    try {
      return await this.db.client.routine.update({
        data: {
          ...(update.name === undefined ? {} : { name: update.name }),
          ...(update.description === undefined ? {} : { description: update.description }),
          ...(update.color === undefined ? {} : { color: update.color }),
          ...(update.icon === undefined ? {} : { icon: update.icon }),
          ...(update.archivedAt === undefined ? {} : { archived_at: update.archivedAt }),
        },
        where: { id },
      });
    } catch (error) {
      throw nameTaken(error, RoutineErrorCode.ROUTINE_NAME_TAKEN);
    }
  }

  async updateTask(id: string, update: RoutineTaskUpdate): Promise<RoutineTaskRow> {
    try {
      return await this.db.client.$transaction(async (tx) => {
        if (update.expectedAssigneeIds !== undefined) {
          await assertAssignees(tx, id, update.expectedAssigneeIds);
        }

        const rotation = update.rotation;

        if (rotation === null) {
          await tx.routineTaskRotation.deleteMany({ where: { task_id: id } });
        } else if (rotation !== undefined) {
          await tx.routineTaskRotationMember.deleteMany({ where: { task_id: id } });
          await tx.routineTaskRotation.upsert({
            create: { ...rotationCreate(rotation), task_id: id },
            update: {
              anchor_date: toDay(rotation.anchorDate),
              anchor_position: rotation.anchorPosition,
              members: { create: memberRows(rotation.memberIds) },
              unit: rotation.unit,
            },
            where: { task_id: id },
          });
        }

        if (update.assigneeIds !== undefined) {
          // Prisma runs a nested `deleteMany` after the `create`, which would drop the new rows: delete first.
          await tx.routineTaskAssignee.deleteMany({ where: { task_id: id } });
        }

        return tx.routineTask.update({
          data: {
            ...taskData(update),
            ...(update.archivedAt === undefined ? {} : { archived_at: update.archivedAt }),
            ...(update.assigneeIds === undefined
              ? {}
              : {
                  assignees: { create: update.assigneeIds.map((user_id) => ({ user_id })) },
                }),
          },
          include: TASK_INCLUDE,
          where: { id },
        });
      });
    } catch (error) {
      throw nameTaken(error, RoutineErrorCode.TASK_NAME_TAKEN);
    }
  }
}
