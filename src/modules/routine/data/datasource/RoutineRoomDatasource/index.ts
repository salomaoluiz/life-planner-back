import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import {
  IRoutineRoomDatasource,
  ROOM_LIST_INCLUDE,
  RoomListRow,
  RoomRow,
} from '@routine/data/repository/datasource/IRoutineRoomDatasource';
import { RoomWrite } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { RoomCreate } from '@routine/domain/repository';
import { Database } from '@shared/infra/db/Database';

function nameTaken(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new RoutineError(RoutineErrorCode.ROOM_NAME_TAKEN, 'A room with this name exists');
  }

  return error;
}

@Injectable()
export class RoutineRoomDatasource implements IRoutineRoomDatasource {
  constructor(private readonly db: Database) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.routineRoom.count({ where: { owner, owner_id: ownerId } });
  }

  async countTasksUsing(roomId: string): Promise<number> {
    return this.db.client.routineTask.count({
      where: { archived_at: null, room_id: roomId, routine: { archived_at: null } },
    });
  }

  async create(write: RoomCreate): Promise<RoomRow> {
    try {
      return await this.db.client.routineRoom.create({
        data: {
          color: write.color,
          icon: write.icon,
          name: write.name,
          owner: write.owner,
          owner_id: write.ownerId,
          position: write.position,
        },
      });
    } catch (error) {
      throw nameTaken(error);
    }
  }

  // The tasks keep existing: the foreign key sets their `room_id` to NULL.
  async delete(id: string): Promise<void> {
    await this.db.client.routineRoom.delete({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.$transaction(async (tx) => {
      const rooms = await tx.routineRoom.deleteMany({ where: { owner, owner_id: ownerId } });

      await tx.routineRoomList.deleteMany({ where: { owner, owner_id: ownerId } });

      return rooms.count;
    });
  }

  async existsName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    const rows = await this.db.client.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "routine_rooms"
      WHERE "owner" = ${owner}::"OwnerType" AND "owner_id" = ${ownerId}
        AND lower(immutable_unaccent("name")) = lower(immutable_unaccent(${name}::text))
        AND (${exceptId ?? null}::text IS NULL OR "id" <> ${exceptId ?? null}::text)
      LIMIT 1`;

    return rows.length > 0;
  }

  async findById(id: string): Promise<null | RoomRow> {
    return this.db.client.routineRoom.findUnique({ where: { id } });
  }

  async findByOwner(owner: OwnerType, ownerId: string): Promise<RoomRow[]> {
    return this.db.client.routineRoom.findMany({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      where: { owner, owner_id: ownerId },
    });
  }

  async findSeed(owner: OwnerType, ownerId: string): Promise<Date | null> {
    const row = await this.db.client.routineRoomList.findUnique({
      where: { owner_owner_id: { owner, owner_id: ownerId } },
    });

    return row?.seeded_at ?? null;
  }

  async list(owner: OwnerType, ownerId: string): Promise<RoomListRow[]> {
    return this.db.client.routineRoom.findMany({
      include: ROOM_LIST_INCLUDE,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      where: { owner, owner_id: ownerId },
    });
  }

  // ONE statement (a nested write would run its `deleteMany` after the `create`, and a loop costs one statement per room).
  async reorder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    const values = Prisma.join(
      ids.map((id, position) => Prisma.sql`(${id}::text, ${position}::smallint)`),
    );

    await this.db.client.$executeRaw`
      UPDATE "routine_rooms" AS r
      SET "position" = v."position", "updated_at" = now()
      FROM (VALUES ${values}) AS v("id", "position")
      WHERE r."id" = v."id" AND r."owner" = ${owner}::"OwnerType" AND r."owner_id" = ${ownerId}`;
  }

  // The seed record is inserted first with ON CONFLICT DO NOTHING: when 0 rows were inserted another request seeded already and
  // the rooms are only read; the loser never creates rooms.
  async seed(owner: OwnerType, ownerId: string, rooms: RoomWrite[]): Promise<RoomListRow[]> {
    return this.db.client.$transaction(async (tx) => {
      const inserted = await tx.$executeRaw`
        INSERT INTO "routine_room_lists" ("owner", "owner_id", "seeded_at")
        VALUES (${owner}::"OwnerType", ${ownerId}, now())
        ON CONFLICT DO NOTHING`;

      if (inserted > 0) {
        await tx.routineRoom.createMany({
          data: rooms.map((room, position) => ({
            color: room.color,
            icon: room.icon,
            name: room.name,
            owner,
            owner_id: ownerId,
            position,
          })),
        });
      }

      return tx.routineRoom.findMany({
        include: ROOM_LIST_INCLUDE,
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        where: { owner, owner_id: ownerId },
      });
    });
  }

  async update(id: string, input: Partial<RoomWrite>): Promise<RoomRow> {
    try {
      return await this.db.client.routineRoom.update({
        data: {
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.color === undefined ? {} : { color: input.color }),
          ...(input.icon === undefined ? {} : { icon: input.icon }),
        },
        where: { id },
      });
    } catch (error) {
      throw nameTaken(error);
    }
  }
}
