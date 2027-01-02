import {
  ExpensePlanApiType,
  RoutineApiType,
  StockConsumptionApiType,
  StockLinkApiType,
  StockLinkHomeApiType,
  StockLinkLiteApiType,
  StockRestoredApiType,
  TaskApiType,
} from '@api/routine/v1/dto/routine.dto';
import { toGoalOutput } from '@api/routine/v1/routine-goal-output';
import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineSummaryView } from '@routine/domain/entity/RoutineEntity';
import { RoomRef, RoomView, toRoomRef } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { isMaintenance } from '@routine/domain/service/MaintenanceRule';
import { openDateOf } from '@routine/domain/service/RoutineSchedule';
import { stockState } from '@routine/domain/service/RoutineStockState';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  RevertRoutineConsumptionOutput,
  RoutineConsumptionResult,
} from '@stock/application/dto/RoutineConsumption';
import { StockSnapshot } from '@stock/domain/repository';

export function toRoutineOutput(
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
// Spec 185: `nextDueDate` is the open date of a task counting from the last time done (its `floating` state, or the date the detail
// already computed); null for a calendar task.
// Spec 188: `expensePlan` is the plan the task drives (the API layer reads it with the batched read; null without one).
export function toTaskOutput(
  task: { nextDueDate?: null | string } & RoutineTaskEntity,
  stockItems: StockLinkApiType[] = [],
  expensePlan: ExpensePlanApiType | null = null,
): TaskApiType {
  return {
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    assigneeIds: task.assigneeIds,
    assignmentMode: task.assignmentMode,
    endDate: task.endDate,
    expensePlan,
    frequency: task.frequency,
    ...(task.goal ? { goal: toGoalOutput(task.goal) } : {}),
    id: task.id,
    lastDoneBefore: task.lastDoneBefore,
    maintenance: toMaintenanceOutput(task),
    name: task.name,
    nextDueDate: task.nextDueDate ?? (task.floating ? openDateOf(task) : null),
    notes: task.notes,
    roomId: task.roomId,
    rotation: task.rotation
      ? {
          anchorDate: task.rotation.anchorDate,
          anchorPosition: task.rotation.anchorPosition,
          memberIds: task.rotation.memberIds,
          unit: task.rotation.unit,
        }
      : null,
    routineId: task.routineId,
    scheduleChangedOn: task.scheduleChangedOn,
    scheduleMode: task.scheduleMode,
    startDate: task.startDate,
    stockItems,
    stockMode: task.stockMode,
    time: task.time,
    weight: task.weight,
  };
}
// The computed choice of a task (the stored one wins; without it, automatic).
export function toMaintenanceOutput(
  task: Pick<RoutineTaskEntity, 'frequency' | 'maintenance' | 'scheduleMode'>,
) {
  const { automatic, value } = isMaintenance(task);

  return { automatic, value };
}
export function toRoomRefOutput(room: RoomRef): RoomRef {
  return toRoomRef(room);
}
// Spec 185 decision 7: the rooms IN USE by the returned items, ordered by position (no extra query: they ride on the tasks).
export function roomsInUse(items: { task: Pick<DayTask, 'room'> }[]): RoomRef[] {
  const rooms = new Map<string, RoomRef>();

  for (const { task } of items) {
    if (task.room) {
      rooms.set(task.room.id, toRoomRef(task.room));
    }
  }

  return [...rooms.values()].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}
// `GET rooms` item: the owner as `{ type, id }` plus the count of active tasks.
export function toRoomOutput(room: RoomView) {
  return {
    color: room.color,
    icon: room.icon,
    id: room.id,
    name: room.name,
    owner: { id: room.ownerId, type: room.owner },
    position: room.position,
    taskCount: room.taskCount,
  };
}

// Spec 186: what the stock says about the items the tasks link (one batched read, keyed by item id).
export type StockSnapshots = Map<string, StockSnapshot>;

const DECIMALS = 3;

// Decimal strings with 3 places, as the stock API prints quantities.
export function toQuantityOutput(quantity: number): string {
  return quantity.toFixed(DECIMALS);
}

function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}
// The ids of every item linked by the tasks (the batched snapshot asks for them; none = no stock read at all).
export function linkedItemIds(tasks: { stockLinks: RoutineTaskStockLink[] }[]): string[] {
  return [...new Set(tasks.flatMap((task) => task.stockLinks.map((link) => link.itemId)))];
}
// A link whose item the viewer cannot read is left out (nothing about it is revealed).
export function toLinkOutput(
  link: RoutineTaskStockLink,
  snapshots: StockSnapshots,
): null | StockLinkApiType {
  const item = snapshots.get(link.itemId);

  if (!item) {
    return null;
  }

  const { state, timesLeft } = stockState({
    item: { minQuantity: item.minQuantity, quantity: item.quantity, unit: item.unit },
    linkQuantity: link.quantity,
    linkUnit: link.unit,
  });
  const forecasted = item.forecastStatus === 'OK' || item.forecastStatus === 'SCHEDULED';

  return {
    description: item.description,
    forecastEmptyDate: forecasted && item.forecastEmptyDate ? dayOf(item.forecastEmptyDate) : null,
    itemId: link.itemId,
    quantity: toQuantityOutput(link.quantity),
    state,
    stockQuantity: toQuantityOutput(item.quantity),
    timesLeft,
    unit: link.unit,
  };
}
export function toLinksOutput(
  links: RoutineTaskStockLink[],
  snapshots: StockSnapshots,
): StockLinkApiType[] {
  return links.flatMap((link) => toLinkOutput(link, snapshots) ?? []);
}
// The occurrence views carry the link without the forecast date.
export function toLinkLiteOutput(
  links: RoutineTaskStockLink[],
  snapshots: StockSnapshots,
): StockLinkLiteApiType[] {
  return toLinksOutput(links, snapshots).map((link) => ({
    description: link.description,
    itemId: link.itemId,
    quantity: link.quantity,
    state: link.state,
    stockQuantity: link.stockQuantity,
    timesLeft: link.timesLeft,
    unit: link.unit,
  }));
}
// Home: only the items that are low or out.
export function toHomeLinks(
  links: RoutineTaskStockLink[],
  snapshots: StockSnapshots,
): StockLinkHomeApiType[] {
  return toLinksOutput(links, snapshots).flatMap((link) =>
    link.state === 'LOW' || link.state === 'OUT'
      ? [{ itemId: link.itemId, state: link.state }]
      : [],
  );
}
// The answer of a mark write about the stock: one entry per linked item in link order (what the stock took out, or why nothing was).
export function toConsumptionOutput(args: {
  links: RoutineTaskStockLink[];
  results: RoutineConsumptionResult[];
  skipped: { itemId: string }[];
  snapshots: StockSnapshots;
}): StockConsumptionApiType[] {
  const { links, results, skipped, snapshots } = args;

  return links.flatMap((link): StockConsumptionApiType[] => {
    const result = results.find((candidate) => candidate.itemId === link.itemId);
    const item = snapshots.get(link.itemId);

    if (result) {
      return [
        {
          consumed: toQuantityOutput(result.consumed),
          description: result.description === '' ? (item?.description ?? '') : result.description,
          fromExpiredLot: result.fromExpiredLot,
          itemId: result.itemId,
          outOfStock: result.outOfStock,
          remaining: toQuantityOutput(result.remaining),
          requested: toQuantityOutput(result.requested),
          ...(result.skipped === undefined ? {} : { skipped: result.skipped }),
          unit: result.unit,
        },
      ];
    }

    if (!skipped.some((entry) => entry.itemId === link.itemId)) {
      return [];
    }

    return [
      {
        consumed: toQuantityOutput(0),
        description: item?.description ?? '',
        fromExpiredLot: false,
        itemId: link.itemId,
        outOfStock: item ? item.quantity <= 0 : false,
        remaining: toQuantityOutput(item?.quantity ?? 0),
        requested: toQuantityOutput(link.quantity),
        skipped: 'USER',
        unit: link.unit,
      },
    ];
  });
}
export function toRestoredOutput(
  restored: RevertRoutineConsumptionOutput['restored'],
): StockRestoredApiType[] {
  return restored.map((entry) => ({
    description: entry.description,
    itemId: entry.itemId,
    quantity: toQuantityOutput(entry.quantity),
    unit: entry.unit,
  }));
}
