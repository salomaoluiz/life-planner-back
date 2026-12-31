import { Injectable } from '@nestjs/common';

import { OwnerType, StockUnit } from '@db/client';
import {
  IRoutineStockDatasource,
  STOCK_DEMAND_TASK_SELECT,
  STOCK_LINK_TASK_SELECT,
  STOCK_MARK_LABEL_SELECT,
  StockDemandTaskRow,
  StockLinkBare,
  StockLinkRow,
  StockMarkLabelRow,
} from '@routine/data/repository/datasource/IRoutineStockDatasource';
import { Database } from '@shared/infra/db/Database';

// Spec 186: the links of a task to stock items. Writes run on the ambient client, so a caller's transaction covers them.
@Injectable()
export class RoutineStockDatasource implements IRoutineStockDatasource {
  constructor(private readonly db: Database) {}

  // Active tasks of active routines.
  async countByItems(itemIds: string[]): Promise<{ count: number; itemId: string }[]> {
    if (itemIds.length === 0) {
      return [];
    }

    const rows = await this.db.client.routineTaskStockItem.groupBy({
      _count: { _all: true },
      by: ['item_id'],
      where: {
        item_id: { in: itemIds },
        task: { archived_at: null, routine: { archived_at: null } },
      },
    });

    return rows.map((row) => ({ count: row._count._all, itemId: row.item_id }));
  }

  async deleteLinks(pairs: { itemId: string; taskId: string }[]): Promise<void> {
    if (pairs.length === 0) {
      return;
    }

    await this.db.client.routineTaskStockItem.deleteMany({
      where: { OR: pairs.map((pair) => ({ item_id: pair.itemId, task_id: pair.taskId })) },
    });
  }

  async deleteLinksByItemAndOwnerMismatch(
    itemId: string,
    owner: OwnerType,
    ownerId: string,
  ): Promise<{ taskId: string; taskName: string }[]> {
    const rows = await this.db.client.routineTaskStockItem.findMany({
      orderBy: { task_id: 'asc' },
      select: { task: { select: { id: true, name: true } } },
      where: {
        item_id: itemId,
        task: { routine: { OR: [{ owner: { not: owner } }, { owner_id: { not: ownerId } }] } },
      },
    });

    if (rows.length === 0) {
      return [];
    }

    await this.db.client.routineTaskStockItem.deleteMany({
      where: { item_id: itemId, task_id: { in: rows.map((row) => row.task.id) } },
    });

    return rows.map((row) => ({ taskId: row.task.id, taskName: row.task.name }));
  }

  // ONE joined read (the tasks, their routine and their links).
  async findDemandTasks(taskIds: string[]): Promise<StockDemandTaskRow[]> {
    if (taskIds.length === 0) {
      return [];
    }

    return this.db.client.routineTask.findMany({
      select: STOCK_DEMAND_TASK_SELECT,
      where: { id: { in: taskIds } },
    });
  }

  async findLinksByItems(itemIds: string[]): Promise<StockLinkRow[]> {
    if (itemIds.length === 0) {
      return [];
    }

    return this.db.client.routineTaskStockItem.findMany({
      include: { task: { select: STOCK_LINK_TASK_SELECT } },
      orderBy: [{ item_id: 'asc' }, { task_id: 'asc' }],
      where: { item_id: { in: itemIds } },
    });
  }

  async findMarkLabels(markIds: string[]): Promise<StockMarkLabelRow[]> {
    if (markIds.length === 0) {
      return [];
    }

    return this.db.client.routineTaskMark.findMany({
      select: STOCK_MARK_LABEL_SELECT,
      where: { id: { in: markIds } },
    });
  }

  async findTaskLinks(taskIds: string[]): Promise<StockLinkBare[]> {
    if (taskIds.length === 0) {
      return [];
    }

    return this.db.client.routineTaskStockItem.findMany({
      orderBy: [{ task_id: 'asc' }, { position: 'asc' }],
      where: { task_id: { in: taskIds } },
    });
  }

  // The caller guarantees the task has no link to `toItemId` yet (the primary key would refuse it).
  async moveLinks(
    updates: { fromItemId: string; taskId: string; toItemId: string; unit: string }[],
  ): Promise<void> {
    for (const update of updates) {
      await this.db.client.routineTaskStockItem.updateMany({
        data: { item_id: update.toItemId, unit: update.unit as StockUnit },
        where: { item_id: update.fromItemId, task_id: update.taskId },
      });
    }
  }

  // Prisma runs a nested `deleteMany` AFTER the `create`, so the replace is two explicit statements.
  async replaceLinks(
    taskId: string,
    links: { itemId: string; position: number; quantity: number; unit: string }[],
  ): Promise<void> {
    await this.db.client.routineTaskStockItem.deleteMany({ where: { task_id: taskId } });

    if (links.length === 0) {
      return;
    }

    await this.db.client.routineTaskStockItem.createMany({
      data: links.map((link) => ({
        item_id: link.itemId,
        position: link.position,
        quantity: link.quantity,
        task_id: taskId,
        unit: link.unit as StockUnit,
      })),
    });
  }
}
