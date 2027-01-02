import { Inject, Injectable } from '@nestjs/common';

import { toCommentEntity } from '@routine/data/datasource/mapper/RoutineCommentMapper';
import { IRoutineCommentDatasource } from '@routine/data/repository/datasource/IRoutineCommentDatasource';
import {
  OccurrenceCommentCount,
  RoutineCommentTotals,
  RoutineOccurrenceCommentEntity,
} from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { COMMENT_LIMIT_PER_OCCURRENCE, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { CommentWrite, IRoutineCommentRepository } from '@routine/domain/repository';

@Injectable()
export class RoutineCommentRepository implements IRoutineCommentRepository {
  constructor(
    @Inject('IRoutineCommentDatasource') private readonly datasource: IRoutineCommentDatasource,
  ) {}

  async countByOccurrences(
    pairs: { dueDate: string; taskId: string }[],
    viewerId: string,
  ): Promise<Map<string, OccurrenceCommentCount>> {
    const wanted = new Set(pairs.map((pair) => `${pair.taskId}|${pair.dueDate}`));
    const result = new Map<string, OccurrenceCommentCount>();

    for (const row of await this.datasource.countByOccurrences(pairs, viewerId)) {
      const key = `${row.task_id}|${row.due_date}`;

      if (wanted.has(key)) {
        result.set(key, { count: Number(row.count), unread: row.unread });
      }
    }

    return result;
  }

  async countByRoutines(routineIds: string[]): Promise<Map<string, RoutineCommentTotals>> {
    const result = new Map<string, RoutineCommentTotals>();

    for (const row of await this.datasource.countByRoutines(routineIds)) {
      const totals = result.get(row.routine_id) ?? { routine: 0, tasks: new Map<string, number>() };

      totals.routine += Number(row.count);
      totals.tasks.set(row.task_id, Number(row.count));
      result.set(row.routine_id, totals);
    }

    return result;
  }

  async countForOccurrence(taskId: string, dueDate: string): Promise<number> {
    return this.datasource.countForOccurrence(taskId, dueDate);
  }

  async create(input: CommentWrite): Promise<RoutineOccurrenceCommentEntity> {
    const row = await this.datasource.create(input, COMMENT_LIMIT_PER_OCCURRENCE);

    if (row === null) {
      throw new RoutineError(
        RoutineErrorCode.COMMENT_LIMIT,
        'The occurrence reached the comment limit',
      );
    }

    return toCommentEntity(row);
  }

  async delete(id: string): Promise<void> {
    await this.datasource.delete(id);
  }

  async deleteReadsByMember(familyId: string, userId: string): Promise<void> {
    await this.datasource.deleteReadsByMember(familyId, userId);
  }

  async findById(id: string): Promise<null | RoutineOccurrenceCommentEntity> {
    const row = await this.datasource.findById(id);

    return row ? toCommentEntity(row) : null;
  }

  async findReadAt(taskId: string, dueDate: string, userId: string): Promise<Date | null> {
    return this.datasource.findReadAt(taskId, dueDate, userId);
  }

  async list(taskId: string, dueDate: string): Promise<RoutineOccurrenceCommentEntity[]> {
    return (await this.datasource.list(taskId, dueDate)).map(toCommentEntity);
  }

  async markRead(taskId: string, dueDate: string, userId: string, lastReadAt: Date): Promise<void> {
    await this.datasource.markRead(taskId, dueDate, userId, lastReadAt);
  }

  async update(
    id: string,
    input: { body: string; editedAt: Date; mentions: string[] },
  ): Promise<RoutineOccurrenceCommentEntity> {
    return toCommentEntity(await this.datasource.update(id, input));
  }
}
