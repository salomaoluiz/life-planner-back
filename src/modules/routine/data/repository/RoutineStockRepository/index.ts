import { Inject, Injectable } from '@nestjs/common';

import {
  fromDay,
  toFrequency,
  toStockLink,
} from '@routine/data/datasource/mapper/RoutineTaskMapper';
import { IRoutineStockDatasource } from '@routine/data/repository/datasource/IRoutineStockDatasource';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import {
  IRoutineStockRepository,
  RoutineDemandTask,
  RoutineItemLink,
  RoutineLinkWrite,
  RoutineMarkLabel,
  RoutineStockRemoval,
} from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class RoutineStockRepository implements IRoutineStockRepository {
  constructor(
    @Inject('IRoutineStockDatasource') private readonly datasource: IRoutineStockDatasource,
  ) {}

  async countByItems(itemIds: string[]): Promise<Map<string, number>> {
    const rows = await this.datasource.countByItems(itemIds);

    return new Map(rows.map((row) => [row.itemId, row.count]));
  }

  async deleteLinks(pairs: { itemId: string; taskId: string }[]): Promise<void> {
    await this.datasource.deleteLinks(pairs);
  }

  async deleteLinksByItemAndOwnerMismatch(
    itemId: string,
    owner: OwnerType,
    ownerId: string,
  ): Promise<RoutineStockRemoval[]> {
    return this.datasource.deleteLinksByItemAndOwnerMismatch(itemId, owner, ownerId);
  }

  async findDemandTasks(taskIds: string[]): Promise<RoutineDemandTask[]> {
    const rows = await this.datasource.findDemandTasks(taskIds);

    return rows.map((row) => ({
      endDate: row.end_date === null ? null : fromDay(row.end_date),
      frequency: toFrequency(row),
      links: row.stock_items.map(toStockLink),
      routineArchived: row.routine.archived_at !== null,
      taskArchived: row.archived_at !== null,
      taskId: row.id,
    }));
  }

  async findLinksByItems(itemIds: string[]): Promise<RoutineItemLink[]> {
    const rows = await this.datasource.findLinksByItems(itemIds);

    return rows.map((row) => ({
      frequency: toFrequency(row.task),
      itemId: row.item_id,
      ownerId: row.task.routine.owner_id,
      ownerType: row.task.routine.owner as OwnerType,
      quantity: toStockLink(row).quantity,
      routineArchived: row.task.routine.archived_at !== null,
      routineColor: row.task.routine.color,
      routineId: row.task.routine.id,
      routineName: row.task.routine.name,
      taskArchived: row.task.archived_at !== null,
      taskId: row.task.id,
      taskName: row.task.name,
      unit: toStockLink(row).unit,
    }));
  }

  async findMarkLabels(markIds: string[]): Promise<RoutineMarkLabel[]> {
    const rows = await this.datasource.findMarkLabels(markIds);

    return rows.map((row) => ({
      doneById: row.done_by_id,
      dueDate: fromDay(row.due_date),
      markId: row.id,
      routineId: row.task.routine_id,
      taskId: row.task.id,
      taskName: row.task.name,
    }));
  }

  async findTaskLinks(taskIds: string[]): Promise<({ taskId: string } & RoutineTaskStockLink)[]> {
    const rows = await this.datasource.findTaskLinks(taskIds);

    return rows.map((row) => ({ ...toStockLink(row), taskId: row.task_id }));
  }

  async moveLinks(
    updates: {
      fromItemId: string;
      taskId: string;
      toItemId: string;
      unit: RoutineTaskStockLink['unit'];
    }[],
  ): Promise<void> {
    await this.datasource.moveLinks(updates);
  }

  async replaceLinks(taskId: string, links: RoutineLinkWrite[]): Promise<void> {
    await this.datasource.replaceLinks(taskId, links);
  }
}
