import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 186: a link written on a task (the list is replaced as a whole).
export type RoutineLinkWrite = RoutineTaskStockLink;
// A link of an item with the task and routine that own it (what the stock reads need: the demand, the task list of an item).
export interface RoutineItemLink {
  frequency: TaskFrequency;
  itemId: string;
  ownerId: string;
  ownerType: OwnerType;
  quantity: number;
  routineArchived: boolean;
  routineColor: string;
  routineId: string;
  routineName: string;
  taskArchived: boolean;
  taskId: string;
  taskName: string;
  unit: RoutineTaskStockLink['unit'];
}
// What the scheduled demand of a task needs (spec 186 FR 21).
export interface RoutineDemandTask {
  endDate: null | string;
  frequency: TaskFrequency;
  links: RoutineTaskStockLink[];
  routineArchived: boolean;
  taskArchived: boolean;
  taskId: string;
}
// What the history of an item shows for the mark of a routine consumption.
export interface IRoutineStockRepository {
  // Active tasks of active routines per item (items without links are absent).
  countByItems(itemIds: string[]): Promise<Map<string, number>>;
  deleteLinks(pairs: { itemId: string; taskId: string }[]): Promise<void>;
  // Removes the links of the item whose routine belongs to another owner and says which tasks lost it.
  deleteLinksByItemAndOwnerMismatch(
    itemId: string,
    owner: OwnerType,
    ownerId: string,
  ): Promise<RoutineStockRemoval[]>;
  // ONE joined read of the tasks (a task that does not exist is absent).
  findDemandTasks(taskIds: string[]): Promise<RoutineDemandTask[]>;
  // ONE joined read.
  findLinksByItems(itemIds: string[]): Promise<RoutineItemLink[]>;
  // ONE read; a mark whose task is gone is simply absent.
  findMarkLabels(markIds: string[]): Promise<RoutineMarkLabel[]>;
  // The links of those tasks (ordered by task, then position), without loading the tasks.
  findTaskLinks(taskIds: string[]): Promise<({ taskId: string } & RoutineTaskStockLink)[]>;
  moveLinks(
    updates: {
      fromItemId: string;
      taskId: string;
      toItemId: string;
      unit: RoutineTaskStockLink['unit'];
    }[],
  ): Promise<void>;
  // Explicit deleteMany then createMany (Prisma runs a nested deleteMany AFTER create); runs in the caller's transaction.
  replaceLinks(taskId: string, links: RoutineLinkWrite[]): Promise<void>;
}
export interface RoutineMarkLabel {
  doneById: null | string;
  dueDate: string;
  markId: string;
  routineId: string;
  taskId: string;
  taskName: string;
}
export interface RoutineStockRemoval {
  taskId: string;
  taskName: string;
}
