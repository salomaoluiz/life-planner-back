import { Inject, Injectable } from '@nestjs/common';

import { IRoutineNoticeDatasource } from '@routine/data/repository/datasource/IRoutineNoticeDatasource';
import { IRoutineNoticeRepository, muteKey } from '@routine/domain/repository';

@Injectable()
export class RoutineNoticeRepository implements IRoutineNoticeRepository {
  constructor(
    @Inject('IRoutineNoticeDatasource') private readonly datasource: IRoutineNoticeDatasource,
  ) {}

  async findMutes(routineIds: string[]): Promise<Set<string>> {
    const rows = await this.datasource.findByRoutines(routineIds);

    return new Set(rows.map((row) => muteKey(row.routine_id, row.user_id)));
  }

  async findMutesOfUser(userId: string): Promise<Set<string>> {
    return new Set((await this.datasource.findByUser(userId)).map((row) => row.routine_id));
  }

  async isMuted(routineId: string, userId: string): Promise<boolean> {
    return this.datasource.exists(routineId, userId);
  }

  async setMuted(routineId: string, userId: string, muted: boolean): Promise<void> {
    if (muted) {
      await this.datasource.create(routineId, userId);

      return;
    }

    await this.datasource.delete(routineId, userId);
  }
}
