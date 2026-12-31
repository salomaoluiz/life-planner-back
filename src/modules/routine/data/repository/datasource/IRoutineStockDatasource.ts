import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const STOCK_LINK_TASK_SELECT = {
  archived_at: true,
  day_period: true,
  frequency_interval: true,
  frequency_kind: true,
  frequency_unit: true,
  id: true,
  name: true,
  routine: {
    select: { archived_at: true, color: true, id: true, name: true, owner: true, owner_id: true },
  },
  time_kind: true,
  time_of_day: true,
  times_per_week: true,
  weekdays: true,
} satisfies Prisma.RoutineTaskSelect;
// What the scheduled demand needs of a task: its schedule, end date, archive state and links.
export const STOCK_DEMAND_TASK_SELECT = {
  ...STOCK_LINK_TASK_SELECT,
  end_date: true,
  stock_items: { orderBy: { position: 'asc' } },
} satisfies Prisma.RoutineTaskSelect;
export const STOCK_MARK_LABEL_SELECT = {
  done_by_id: true,
  due_date: true,
  id: true,
  task: { select: { id: true, name: true, routine_id: true } },
} satisfies Prisma.RoutineTaskMarkSelect;

export interface IRoutineStockDatasource {
  countByItems(itemIds: string[]): Promise<{ count: number; itemId: string }[]>;
  deleteLinks(pairs: { itemId: string; taskId: string }[]): Promise<void>;
  deleteLinksByItemAndOwnerMismatch(
    itemId: string,
    owner: OwnerType,
    ownerId: string,
  ): Promise<{ taskId: string; taskName: string }[]>;
  findDemandTasks(taskIds: string[]): Promise<StockDemandTaskRow[]>;
  findLinksByItems(itemIds: string[]): Promise<StockLinkRow[]>;
  findMarkLabels(markIds: string[]): Promise<StockMarkLabelRow[]>;
  findTaskLinks(taskIds: string[]): Promise<StockLinkBare[]>;
  moveLinks(
    updates: { fromItemId: string; taskId: string; toItemId: string; unit: string }[],
  ): Promise<void>;
  replaceLinks(
    taskId: string,
    links: { itemId: string; position: number; quantity: number; unit: string }[],
  ): Promise<void>;
}
export type StockDemandTaskRow = Prisma.RoutineTaskGetPayload<{
  select: typeof STOCK_DEMAND_TASK_SELECT;
}>;
export type StockLinkBare = Prisma.RoutineTaskStockItemGetPayload<object>;
export type StockLinkRow = Prisma.RoutineTaskStockItemGetPayload<{
  include: { task: { select: typeof STOCK_LINK_TASK_SELECT } };
}>;
export type StockMarkLabelRow = Prisma.RoutineTaskMarkGetPayload<{
  select: typeof STOCK_MARK_LABEL_SELECT;
}>;
