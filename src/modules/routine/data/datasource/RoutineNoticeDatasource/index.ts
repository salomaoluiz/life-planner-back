import { Injectable } from '@nestjs/common';

import { IRoutineNoticeDatasource } from '@routine/data/repository/datasource/IRoutineNoticeDatasource';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class RoutineNoticeDatasource implements IRoutineNoticeDatasource {
  constructor(private readonly db: Database) {}

  // INSERT ... ON CONFLICT DO NOTHING: muting twice is one row.
  async create(routineId: string, userId: string): Promise<void> {
    await this.db.client.routineNoticeMute.createMany({
      data: [{ routine_id: routineId, user_id: userId }],
      skipDuplicates: true,
    });
  }

  async delete(routineId: string, userId: string): Promise<void> {
    await this.db.client.routineNoticeMute.deleteMany({
      where: { routine_id: routineId, user_id: userId },
    });
  }

  async exists(routineId: string, userId: string): Promise<boolean> {
    return (
      (await this.db.client.routineNoticeMute.findUnique({
        select: { routine_id: true },
        where: { routine_id_user_id: { routine_id: routineId, user_id: userId } },
      })) !== null
    );
  }

  async findByRoutines(routineIds: string[]): Promise<{ routine_id: string; user_id: string }[]> {
    if (routineIds.length === 0) {
      return [];
    }

    return this.db.client.routineNoticeMute.findMany({
      select: { routine_id: true, user_id: true },
      where: { routine_id: { in: routineIds } },
    });
  }

  async findByUser(userId: string): Promise<{ routine_id: string }[]> {
    return this.db.client.routineNoticeMute.findMany({
      select: { routine_id: true },
      where: { user_id: userId },
    });
  }
}
