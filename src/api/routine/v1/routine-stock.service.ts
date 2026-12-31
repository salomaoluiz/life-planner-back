import { Injectable } from '@nestjs/common';

import { linkedItemIds, StockSnapshots } from '@api/routine/v1/routine-output';
import { GetTasksStockDemandsUseCase } from '@routine/application/use-case/GetTasksStockDemandsUseCase';
import { RelinkStockItemsUseCase } from '@routine/application/use-case/RelinkStockItemsUseCase';
import { MarkStockOutcome } from '@routine/application/use-case/SetTaskMarkUseCase';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineLinkUnit, RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';
import { LinkItemFacts } from '@routine/domain/service/RoutineStockLinkRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  RevertRoutineConsumptionOutput,
  RoutineConsumptionResult,
} from '@stock/application/dto/RoutineConsumption';
import { ConsumeForRoutineMarkUseCase } from '@stock/application/use-case/ConsumeForRoutineMarkUseCase';
import { FindItemsByNameKeysUseCase } from '@stock/application/use-case/FindItemsByNameKeysUseCase';
import { GetItemsStockSnapshotUseCase } from '@stock/application/use-case/GetItemsStockSnapshotUseCase';
import { RevertRoutineConsumptionUseCase } from '@stock/application/use-case/RevertRoutineConsumptionUseCase';
import { SetScheduledDemandsUseCase } from '@stock/application/use-case/SetScheduledDemandsUseCase';
import { StockUnits } from '@stock/domain/entity/StockEntity';

const BODY_ITEMS_MAX = 500;
// The routine module names the units as strings, the stock module as an enum (same values).
const STOCK_UNITS: Record<RoutineLinkUnit, StockUnits> = {
  kilogram: StockUnits.KILOGRAM,
  liter: StockUnits.LITER,
  unit: StockUnits.UNIT,
};

// What a write of a mark did to the stock: what was taken out (one result per item asked) and, for DONE -> SKIPPED, what was given back.
export interface AppliedMarkStock {
  restored: null | RevertRoutineConsumptionOutput['restored'];
  results: RoutineConsumptionResult[];
}

// The ids of the items a task body links (a bad shape is the use case's 400: here only the strings are read).
function bodyItemIds(body: Record<string, unknown>): string[] {
  const list = body.stockItems;

  if (!Array.isArray(list)) {
    return [];
  }

  return list
    .flatMap((entry: unknown) => {
      const itemId =
        typeof entry === 'object' && entry !== null ? (entry as { itemId?: unknown }).itemId : null;

      return typeof itemId === 'string' ? [itemId] : [];
    })
    .slice(0, BODY_ITEMS_MAX);
}

// Spec 186: the seam between the routine writes and the stock module. The routine API layer calls the stock use cases through here (the
// two modules never import each other): the snapshot of the linked items, the consumption and revert of a mark, the scheduled demand of
// the tasks and the relink of an owner move. Every method runs in the transaction the caller opened.
@Injectable()
export class RoutineStockService {
  constructor(
    private readonly consumeForRoutineMarkUseCase: ConsumeForRoutineMarkUseCase,
    private readonly findItemsByNameKeysUseCase: FindItemsByNameKeysUseCase,
    private readonly getItemsStockSnapshotUseCase: GetItemsStockSnapshotUseCase,
    private readonly getTasksStockDemandsUseCase: GetTasksStockDemandsUseCase,
    private readonly relinkStockItemsUseCase: RelinkStockItemsUseCase,
    private readonly revertRoutineConsumptionUseCase: RevertRoutineConsumptionUseCase,
    private readonly setScheduledDemandsUseCase: SetScheduledDemandsUseCase,
  ) {}

  // Consumes and reverts what the mark write decided (`stock` of the use case), all in the caller's transaction. Nothing is called for a
  // task without links.
  async applyMark(args: {
    accessibleOwners: OwnerAccess[];
    markId: string;
    stock: MarkStockOutcome;
    taskId: string;
    today: string;
    userId: string;
  }): Promise<AppliedMarkStock> {
    const { accessibleOwners, markId, stock, taskId, today, userId } = args;
    const restored =
      stock.revertGestureId === null
        ? null
        : (
            await this.revertRoutineConsumptionUseCase.execute({
              accessibleOwners,
              gestureId: stock.revertGestureId,
            })
          ).restored;

    if (stock.consumes.length === 0 || stock.gestureId === null) {
      return { restored, results: [] };
    }

    const { results } = await this.consumeForRoutineMarkUseCase.execute({
      accessibleOwners,
      gestureId: stock.gestureId,
      items: stock.consumes.map((entry) => ({ ...entry, linkUnit: STOCK_UNITS[entry.linkUnit] })),
      routineMarkId: markId,
      routineTaskId: taskId,
      today,
      userId,
    });

    return { restored, results };
  }

  // The facts the task save validates the links against, only when the body carries `stockItems` (an unreadable item is simply absent).
  async facts(
    body: Record<string, unknown>,
    accessibleOwners: OwnerAccess[],
  ): Promise<Map<string, LinkItemFacts> | undefined> {
    if (body.stockItems === undefined) {
      return undefined;
    }

    const snapshots = await this.snapshotsOf(bodyItemIds(body), accessibleOwners);

    return new Map(
      [...snapshots].map(([id, item]) => [
        id,
        { owner: item.owner, ownerId: item.ownerId, unit: item.unit },
      ]),
    );
  }

  // After an owner move: each link follows the item with the same name and unit of the new owner; the others are cleared and listed.
  async relink(args: {
    accessibleOwners: OwnerAccess[];
    routineId: string;
    targetOwner: { owner: OwnerType; ownerId: string };
  }): Promise<{ itemName: string; taskId: string; taskName: string }[]> {
    const { accessibleOwners, routineId, targetOwner } = args;
    const { cleared } = await this.relinkStockItemsUseCase.execute({
      describeItems: async (itemIds: string[]) => {
        const items = await this.snapshotsOf(itemIds, accessibleOwners);

        return new Map([...items].map(([id, item]) => [id, item.description]));
      },
      findCandidates: async (names, owner) =>
        this.findItemsByNameKeysUseCase.execute({
          names,
          owner: owner.owner,
          ownerId: owner.ownerId,
        }),
      routineId,
      targetOwner,
    });

    return cleared;
  }

  async revert(gestureId: string, accessibleOwners: OwnerAccess[]): Promise<void> {
    await this.revertRoutineConsumptionUseCase.execute({ accessibleOwners, gestureId });
  }

  // ONE batched read of the items the tasks link; none linked = no read at all.
  async snapshots(
    tasks: { stockLinks: RoutineTaskStockLink[] }[],
    accessibleOwners: OwnerAccess[],
  ): Promise<StockSnapshots> {
    return this.snapshotsOf(linkedItemIds(tasks), accessibleOwners);
  }

  // Makes the scheduled demand of the tasks match what they say now (a removed, archived or unlinked task clears its rows).
  private async snapshotsOf(
    itemIds: string[],
    accessibleOwners: OwnerAccess[],
  ): Promise<StockSnapshots> {
    if (itemIds.length === 0) {
      return new Map();
    }

    const items = await this.getItemsStockSnapshotUseCase.execute({ accessibleOwners, itemIds });

    return new Map(items.map((item) => [item.id, item]));
  }

  async syncDemands(taskIds: string[], today: string): Promise<void> {
    const unique = [...new Set(taskIds)];

    if (unique.length === 0) {
      return;
    }

    const { rows, sources } = await this.getTasksStockDemandsUseCase.execute({
      taskIds: unique,
      today,
    });

    await this.setScheduledDemandsUseCase.execute({
      rows: rows.map((row) => ({ ...row, unit: STOCK_UNITS[row.unit] })),
      sources,
    });
  }
}
