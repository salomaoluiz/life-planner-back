import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma, StockMovement, StockUnit } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import { insertBrand, withBrands } from '@stock/data/datasource/BrandSync';
import { readItemMovementDays, recomputeForecasts } from '@stock/data/datasource/ForecastSync';
import { toOwnerWhere } from '@stock/data/datasource/mapper/OwnerWhere';
import { syncRestockRows } from '@stock/data/datasource/RestockSync';
import {
  CreateStockDatasourceParams,
  DeleteByOwnerStockDatasourceParams,
  ExistsStockDatasourceParams,
  GesturePlannerDatasource,
  IStockDatasource,
  MovementPlannerDatasource,
  NewBrandDatasourceParams,
  RoutineConsumptionParams,
  RoutineConsumptionValueGroup,
  RoutineConsumptionValuesParams,
  RoutineRevertContext,
  StockFilterDatasourceParams,
  StockItemWithLots,
  StockSnapshotRow,
  UpdateStockDatasourceParams,
} from '@stock/data/repository/datasource/IStockDatasource';
import { ExpiringLotRow } from '@stock/domain/entity/ExpiringLot';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { discardValue } from '@stock/domain/service/LotPrice';
import { todayUtc } from '@stock/domain/service/Today';
import { WasteGroupRow, WasteItemRow } from '@stock/domain/service/WasteReport';
import { WasteRow } from '@stock/domain/service/WasteSummary';

// Spec 133 FR 29: the item description, a brand name/description or a barcode.
function searchWhere(q: string): Prisma.StockItemWhereInput[] {
  return [
    { description: { contains: q, mode: 'insensitive' } },
    {
      brands: {
        some: {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { barcodes: { some: { code: q } } },
          ],
        },
      },
    },
  ];
}

const OPEN_LOTS = { lots: { orderBy: { id: 'asc' as const }, where: { quantity: { gt: 0 } } } };

// Spec 123 FR 17/19: attaches the FORECAST row of each item (one indexed statement for all of them).
function ownerClauses(owners: OwnerAccess[]): Prisma.Sql {
  return Prisma.join(
    owners.map(
      (access) =>
        Prisma.sql`(i."owner" = ${access.owner}::"OwnerType" AND i."owner_id" = ${access.ownerId})`,
    ),
    ' OR ',
  );
}
async function withForecastRows<T extends { id: string }>(
  client: Pick<Prisma.TransactionClient, 'stockShoppingListRow'>,
  items: T[],
): Promise<({ forecast_row: { list_id: string; quantity: Prisma.Decimal } | null } & T)[]> {
  const rows =
    items.length === 0
      ? []
      : await client.stockShoppingListRow.findMany({
          select: { item_id: true, list_id: true, quantity: true },
          where: { item_id: { in: items.map((item) => item.id) }, origin: 'FORECAST' },
        });

  return items.map((item) => {
    const row = rows.find((candidate) => candidate.item_id === item.id);

    return { ...item, forecast_row: row ? { list_id: row.list_id, quantity: row.quantity } : null };
  });
}

// The item with its open lots, FORECAST row and full brands (what every write returns).
async function readItem(tx: Prisma.TransactionClient, itemId: string): Promise<StockItemWithLots> {
  const item = await tx.stockItem.findUniqueOrThrow({ include: OPEN_LOTS, where: { id: itemId } });
  const [withBrand] = await withBrands(tx, [item], true);

  return (await withForecastRows(tx, [withBrand]))[0];
}
// Spec 133 FR 11: a movement carries the brand of its lot.
async function brandOfLot(
  tx: Prisma.TransactionClient,
  lotId: string,
): Promise<string | undefined> {
  const lot = await tx.stockLot.findUnique({ select: { brand_id: true }, where: { id: lotId } });

  return lot?.brand_id;
}

// Spec 123 FR 27 + spec 133 FR 24: the value of a DISCARD, recorded when it happens: lot price, else the last price
// paid for the lot's brand (any market), else the cheapest last price among the item's brands, else none. Never
// recomputed afterwards.
async function discardFields(
  tx: Prisma.TransactionClient,
  itemId: string,
  lot: { brand_id?: string; currency: null | string; unit_price_cents: null | number } | undefined,
  quantity: number,
) {
  const needsHistory = lot?.unit_price_cents === null || lot?.unit_price_cents === undefined;
  const last = needsHistory ? await lastPaidPrice(tx, itemId, lot?.brand_id) : undefined;
  const value = discardValue({
    lastPrice: last,
    lotCurrency: lot?.currency ?? undefined,
    lotPriceCents: lot?.unit_price_cents ?? undefined,
    quantity: Math.abs(quantity),
  });

  return {
    currency: value.currency,
    value_cents: value.valueCents,
    value_source: value.source,
  };
}
async function lastPaidPrice(
  tx: Prisma.TransactionClient,
  itemId: string,
  brandId?: string,
): Promise<{ currency: string; unitPriceCents: number } | undefined> {
  // Spec 137 FR 15: only history in the item's current unit is a price of the item.
  const item = await tx.stockItem.findUnique({ select: { unit: true }, where: { id: itemId } });
  const rows = item
    ? await tx.stockPriceHistory.findMany({
        distinct: ['brand_id'],
        orderBy: [{ brand_id: 'asc' }, { date: 'desc' }, { created_at: 'desc' }],
        select: { brand_id: true, currency: true, unit_price_cents: true },
        where: { item_id: itemId, unit: item.unit },
      })
    : [];

  return pickLastPrice(rows, brandId);
}
// The last price of the lot's brand, else the cheapest last price among the item's brands.
function pickLastPrice(
  rows: { brand_id: string; currency: string; unit_price_cents: number }[],
  brandId?: string,
): { currency: string; unitPriceCents: number } | undefined {
  const own = rows.find((row) => row.brand_id === brandId);
  const picked =
    own ?? [...rows].sort((a, b) => a.unit_price_cents - b.unit_price_cents)[0] ?? undefined;

  return picked
    ? { currency: picked.currency, unitPriceCents: picked.unit_price_cents }
    : undefined;
}
// Spec 187: the last paid prices (item unit only) of SEVERAL items in ONE statement, so a routine gesture never reads
// them one item at a time. Items with no history are absent from the map.
function hasLotPrice(lot: { unit_price_cents: null | number } | undefined): boolean {
  return lot?.unit_price_cents !== null && lot?.unit_price_cents !== undefined;
}
async function lastPaidPricesOfItems(
  tx: Prisma.TransactionClient,
  items: { id: string; unit: string }[],
): Promise<Map<string, { brand_id: string; currency: string; unit_price_cents: number }[]>> {
  const byItem = new Map<
    string,
    { brand_id: string; currency: string; unit_price_cents: number }[]
  >();

  if (items.length === 0) {
    return byItem;
  }

  const rows = await tx.stockPriceHistory.findMany({
    distinct: ['item_id', 'brand_id'],
    orderBy: [{ item_id: 'asc' }, { brand_id: 'asc' }, { date: 'desc' }, { created_at: 'desc' }],
    select: { brand_id: true, currency: true, item_id: true, unit_price_cents: true },
    where: { OR: items.map((item) => ({ item_id: item.id, unit: item.unit as StockUnit })) },
  });

  for (const row of rows) {
    byItem.set(row.item_id, [...(byItem.get(row.item_id) ?? []), row]);
  }

  return byItem;
}

// Spec 123 FR 25: any movement on a lot clears its dismissed leftover warning.
async function clearLeftoverDismissals(
  tx: Prisma.TransactionClient,
  lotIds: string[],
): Promise<void> {
  if (lotIds.length === 0) {
    return;
  }

  await tx.stockLot.updateMany({
    data: { leftover_dismissed_at: null, leftover_dismissed_quantity: null },
    where: { id: { in: lotIds }, leftover_dismissed_at: { not: null } },
  });
}

// Spec 186: the lock of a routine mark or revert. ONE statement, items in id order, so two marks never deadlock.
async function lockItemsInOrder(tx: Prisma.TransactionClient, itemIds: string[]): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM "stock_items" WHERE "id" = ANY(${itemIds}::text[]) ORDER BY "id" FOR UPDATE`,
  );
}
async function readLockedItems(
  tx: Prisma.TransactionClient,
  itemIds: string[],
): Promise<StockItemWithLots[]> {
  const items = await tx.stockItem.findMany({
    include: { lots: { orderBy: { id: 'asc' } } },
    orderBy: { id: 'asc' },
    where: { id: { in: itemIds } },
  });

  return withBrands(tx, items, false);
}
// The items as they are after the lot updates (the quantities of the touched lots replaced).
function withLotQuantities(
  items: StockItemWithLots[],
  updates: { id: string; quantity: number }[],
): StockItemWithLots[] {
  const byLot = new Map(updates.map((update) => [update.id, update.quantity]));

  return items.map((item) => ({
    ...item,
    lots: item.lots.map((lot) =>
      byLot.has(lot.id)
        ? { ...lot, quantity: new Prisma.Decimal(byLot.get(lot.id) as number) }
        : lot,
    ),
  }));
}

@Injectable()
export class StockDatasource implements IStockDatasource {
  constructor(private readonly db: Database) {}

  // Spec 116 FR 10: the item row is locked until commit, so movements of one item serialize and the planner
  // always sees committed lots. Nothing is written when the planner throws.
  // Spec 117 FR 8/9: delete the gesture's movements and apply the plan under the item lock.
  async applyGestureChange(
    gestureId: string,
    userId: string,
    planner: GesturePlannerDatasource,
  ): Promise<null | StockItemWithLots> {
    return this.db.client.$transaction(async (tx) => {
      const first = await tx.stockMovement.findFirst({
        where: { gesture_id: gestureId, user_id: userId },
      });

      if (!first) {
        return null;
      }

      const itemId = first.item_id;

      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "stock_items" WHERE "id" = ${itemId} FOR UPDATE`,
      );

      const movements = await tx.stockMovement.findMany({
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        where: { gesture_id: gestureId, user_id: userId },
      });

      if (movements.length === 0) {
        return null;
      }

      const item = await tx.stockItem.findUniqueOrThrow({ where: { id: itemId } });
      const [{ brands }] = await withBrands(tx, [item], true);
      const lots = await tx.stockLot.findMany({
        orderBy: { id: 'asc' },
        where: { item_id: itemId },
      });
      const startedAt = movements[0].created_at;
      const foreign = await tx.stockMovement.findMany({
        select: { created_at: true, lot_id: true },
        where: {
          lot_id: { in: [...new Set(movements.map((movement) => movement.lot_id))] },
          OR: [{ gesture_id: null }, { gesture_id: { not: gestureId } }],
        },
      });
      const plan = planner({
        brands,
        foreign_lot_ids: [...new Set(foreign.map((row) => row.lot_id))],
        item,
        later_lot_ids: [
          ...new Set(foreign.filter((row) => row.created_at >= startedAt).map((row) => row.lot_id)),
        ],
        lots,
        movements,
      });

      await tx.stockMovement.deleteMany({ where: { gesture_id: gestureId, user_id: userId } });

      for (const update of plan.lot_updates) {
        await tx.stockLot.update({
          data: { opened_at: update.opened_at, quantity: update.quantity },
          where: { id: update.id },
        });
      }

      const touched = new Set<string>(plan.lot_updates.map((update) => update.id));

      for (const operation of plan.create) {
        let lotId: string;

        if ('create' in operation.lot) {
          lotId = (await tx.stockLot.create({ data: { ...operation.lot.create, item_id: itemId } }))
            .id;
        } else {
          lotId = operation.lot.id;

          if (operation.update) {
            await tx.stockLot.update({ data: operation.update, where: { id: lotId } });
          }
        }

        touched.add(lotId);

        if (operation.movement) {
          await tx.stockMovement.create({
            data: {
              ...operation.movement,
              ...(operation.movement.type === 'DISCARD'
                ? await discardFields(
                    tx,
                    itemId,
                    lots.find((candidate) => candidate.id === lotId),
                    operation.movement.quantity,
                  )
                : {}),
              brand_id: await brandOfLot(tx, lotId),
              gesture_id: gestureId,
              item_id: itemId,
              lot_id: lotId,
              user_id: userId,
            },
          });
        }
      }

      if (plan.delete_lot_ids.length > 0) {
        await tx.stockLot.deleteMany({ where: { id: { in: plan.delete_lot_ids } } });
      }

      await clearLeftoverDismissals(tx, [...touched]);
      // Spec 118 FR 10: undoing an entry lowers the quantity (a dismissed row may come back).
      await syncRestockRows(tx, [itemId], {
        clearDismissal: movements.some(
          (movement) => movement.type === 'ENTRY' && Number(movement.quantity) > 0,
        ),
      });

      return readItem(tx, itemId);
    });
  }

  async applyMovement(
    itemId: string,
    userId: string,
    planner: MovementPlannerDatasource,
    options?: { client_id?: string; gesture_id?: string; new_brand?: NewBrandDatasourceParams },
  ): Promise<{ item: StockItemWithLots; movements: StockMovement[]; replayed: boolean } | null> {
    return this.db.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT "id" FROM "stock_items" WHERE "id" = ${itemId} FOR UPDATE`,
      );

      if (locked.length === 0) {
        return null;
      }

      // Spec 117 FR 21: a key already applied by this user answers with the stored result (the item is locked,
      // so two requests with one key never run the planner twice).
      if (options?.client_id) {
        const first = await tx.stockMovement.findFirst({
          where: { client_id: options.client_id, user_id: userId },
        });

        if (first) {
          const stored = await tx.stockMovement.findMany({
            orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
            where: first.gesture_id
              ? { gesture_id: first.gesture_id, user_id: userId }
              : { id: first.id },
          });

          return { item: await readItem(tx, itemId), movements: stored, replayed: true };
        }
      }

      const item = await tx.stockItem.findUniqueOrThrow({ where: { id: itemId } });
      // Spec 133 FR 13: the new brand of an ENTRY is created in the same transaction, before the plan runs.
      const created = options?.new_brand
        ? await insertBrand(tx, item, options.new_brand)
        : undefined;
      const [{ brands }] = await withBrands(tx, [item], true);
      const lots = await tx.stockLot.findMany({
        orderBy: { id: 'asc' },
        where: { item_id: itemId },
      });
      const movements: StockMovement[] = [];

      let clientId = options?.client_id;
      const touched = new Set<string>();

      for (const operation of planner(item, lots, brands, created?.id)) {
        let lotId: string;

        if ('create' in operation.lot) {
          const created = await tx.stockLot.create({
            data: { ...operation.lot.create, item_id: itemId },
          });

          lotId = created.id;
        } else {
          lotId = operation.lot.id;

          if (operation.update) {
            await tx.stockLot.update({ data: operation.update, where: { id: lotId } });
          }
        }

        touched.add(lotId);

        if (operation.movement) {
          movements.push(
            await tx.stockMovement.create({
              data: {
                ...operation.movement,
                ...(operation.movement.type === 'DISCARD'
                  ? await discardFields(
                      tx,
                      itemId,
                      lots.find((candidate) => candidate.id === lotId),
                      operation.movement.quantity,
                    )
                  : {}),
                brand_id:
                  'create' in operation.lot
                    ? operation.lot.create.brand_id
                    : lots.find((candidate) => candidate.id === lotId)?.brand_id,
                client_id: clientId,
                gesture_id: options?.gesture_id,
                item_id: itemId,
                lot_id: lotId,
                user_id: userId,
              },
            }),
          );
          // The key lives on the first movement only: it is unique per user.
          clientId = undefined;
        }
      }

      // Spec 133 FR 14: the price typed in an ENTRY becomes the estimate of its brand.
      for (const entry of movements.filter(
        (movement) => movement.type === 'ENTRY' && movement.brand_id && movement.unit_price_cents,
      )) {
        await tx.stockItemBrand.update({
          data: { estimated_unit_price_cents: entry.unit_price_cents },
          where: { id: entry.brand_id as string },
        });
      }

      await clearLeftoverDismissals(tx, [...touched]);
      // Spec 118 FR 10/11: the smart row follows the new quantity; a lowering movement clears the dismissal.
      await syncRestockRows(tx, [itemId], {
        clearDismissal: movements.some((movement) => Number(movement.quantity) < 0),
      });

      return { item: await readItem(tx, itemId), movements, replayed: false };
    });
  }

  // Spec 186 FR 11-13: the consumption of a routine mark, inside the caller's transaction (this joins it). A planner that throws
  // writes nothing. The lots keep their row at quantity 0 (only purchase edits and gesture undo delete lots).
  async applyRoutineConsumption(params: RoutineConsumptionParams): Promise<StockItemWithLots[]> {
    const itemIds = [...new Set(params.item_ids)].sort();

    return this.db.client.$transaction(async (tx) => {
      await lockItemsInOrder(tx, itemIds);

      const items = await readLockedItems(tx, itemIds);
      const operations = params.planner(items);

      if (operations.length === 0) {
        return items;
      }

      const lots = new Map(items.flatMap((item) => item.lots).map((lot) => [lot.id, lot]));
      const updates = new Map<string, number>();

      for (const operation of operations) {
        updates.set(operation.lot_id, operation.new_lot_quantity);
      }

      for (const [id, quantity] of updates) {
        await tx.stockLot.update({ data: { quantity }, where: { id } });
      }

      // Spec 187: the value of what was taken out, recorded now and never recomputed (lot price, else the last paid
      // price of the item, else NONE). The last prices of all items without a lot price come in ONE statement.
      const itemsById = new Map(items.map((item) => [item.id, item]));
      const unpriced = [
        ...new Set(
          operations
            .filter((operation) => !hasLotPrice(lots.get(operation.lot_id)))
            .map((operation) => operation.item_id),
        ),
      ].flatMap((id) => {
        const item = itemsById.get(id);

        return item ? [{ id, unit: item.unit }] : [];
      });
      const lastPrices = await lastPaidPricesOfItems(tx, unpriced);

      await tx.stockMovement.createMany({
        data: operations.map((operation) => {
          const lot = lots.get(operation.lot_id);
          const value = discardValue({
            lastPrice: pickLastPrice(lastPrices.get(operation.item_id) ?? [], lot?.brand_id),
            lotCurrency: lot?.currency ?? undefined,
            lotPriceCents: lot?.unit_price_cents ?? undefined,
            quantity: operation.quantity,
          });

          return {
            brand_id: lot?.brand_id,
            currency: value.currency,
            gesture_id: params.gesture_id,
            item_id: operation.item_id,
            lot_id: operation.lot_id,
            quantity: -operation.quantity,
            reason: 'ROUTINE' as const,
            routine_mark_id: params.routine_mark_id,
            routine_task_id: params.routine_task_id,
            type: 'CONSUME' as const,
            user_id: params.user_id,
            value_cents: value.valueCents,
            value_source: value.source,
          };
        }),
      });
      await clearLeftoverDismissals(tx, [...updates.keys()]);
      await syncRestockRows(tx, itemIds, { clearDismissal: true });

      return withLotQuantities(
        items,
        [...updates].map(([id, quantity]) => ({ id, quantity })),
      );
    });
  }

  // Spec 186 FR 14/15: the gesture is found by id (not by user: any member who can edit the routine may undo).
  async create(params: CreateStockDatasourceParams): Promise<StockItemWithLots> {
    const { brand, first_lot: firstLot, user_id: userId, ...data } = params;

    return this.db.client.$transaction(async (tx) => {
      const item = await tx.stockItem.create({ data });
      // Spec 133 FR 3: every item has at least one brand, created with the item.
      const created = await insertBrand(tx, item, brand);

      if (!firstLot || firstLot.quantity <= 0) {
        await syncRestockRows(tx, [item.id]);

        return readItem(tx, item.id);
      }

      const lot = await tx.stockLot.create({
        data: { ...firstLot, brand_id: created.id, item_id: item.id },
      });

      await tx.stockMovement.create({
        data: {
          brand_id: created.id,
          item_id: item.id,
          lot_id: lot.id,
          quantity: lot.quantity,
          reason: 'MANUAL',
          type: 'ENTRY',
          unit_price_cents: lot.unit_price_cents,
          user_id: userId,
        },
      });
      await syncRestockRows(tx, [item.id]);

      return readItem(tx, item.id);
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.client.stockItem.deleteMany({ where: { id } });
  }

  async deleteByOwner(params: DeleteByOwnerStockDatasourceParams): Promise<number> {
    const { count } = await this.db.client.stockItem.deleteMany({
      where: { owner: params.owner, owner_id: params.owner_id },
    });

    return count;
  }

  async exists(params: ExistsStockDatasourceParams): Promise<boolean> {
    const found = await this.db.client.stockItem.findFirst({
      select: { id: true },
      where: { owner: params.owner, owner_id: params.owner_id },
    });

    return found !== null;
  }

  async revertRoutineGesture(
    gestureId: string,
    planner: (context: RoutineRevertContext) => { id: string; quantity: number }[],
  ): Promise<RoutineRevertContext> {
    return this.db.client.$transaction(async (tx) => {
      const movements = await tx.stockMovement.findMany({
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        where: { gesture_id: gestureId, reason: 'ROUTINE' },
      });

      if (movements.length === 0) {
        return { items: [], movements: [] };
      }

      const itemIds = [...new Set(movements.map((movement) => movement.item_id))].sort();

      await lockItemsInOrder(tx, itemIds);

      const items = await readLockedItems(tx, itemIds);
      const updates = planner({ items, movements });

      for (const update of updates) {
        await tx.stockLot.update({ data: { quantity: update.quantity }, where: { id: update.id } });
      }

      await tx.stockMovement.deleteMany({
        where: { gesture_id: gestureId, reason: 'ROUTINE' },
      });
      await clearLeftoverDismissals(
        tx,
        updates.map((update) => update.id),
      );
      await syncRestockRows(tx, itemIds, { clearDismissal: false });

      return { items: withLotQuantities(items, updates), movements };
    });
  }

  // Spec 123 FR 14: the items of the owners whose forecast was not computed today (stock-only items have none).
  async findByLotId(lotId: string): Promise<null | StockItemWithLots> {
    const lot = await this.db.client.stockLot.findUnique({
      select: { item_id: true },
      where: { id: lotId },
    });

    return lot ? this.findById(lot.item_id) : null;
  }

  async findByNameKeys(
    owner: OwnerType,
    ownerId: string,
    names: string[],
  ): Promise<{ description: string; id: string; unit: StockUnit }[]> {
    if (names.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<
      { description: string; id: string; unit: StockUnit }[]
    >(Prisma.sql`
      SELECT i."id" AS "id", i."description" AS "description", i."unit" AS "unit"
      FROM "stock_items" i
      WHERE i."owner" = ${owner}::"OwnerType" AND i."owner_id" = ${ownerId}
        AND lower(immutable_unaccent(trim(i."description"))) IN (
          SELECT lower(immutable_unaccent(trim(n))) FROM unnest(${names}::text[]) AS n)
      ORDER BY i."id"
    `);
  }

  async findFirstDiscardDate(owners: OwnerAccess[]): Promise<Date | null> {
    if (owners.length === 0) {
      return null;
    }

    const [row] = await this.db.client.$queryRaw<{ first: Date | null }[]>(Prisma.sql`
      SELECT MIN(m."created_at") AS "first"
      FROM "stock_movements" m JOIN "stock_items" i ON i."id" = m."item_id"
      WHERE m."type" = 'DISCARD' AND (${ownerClauses(owners)})
    `);

    return row?.first ?? null;
  }

  async findMovementDays(itemId: string, today: Date, windowDays: number) {
    return readItemMovementDays(this.db.client, itemId, today, windowDays);
  }

  async findStaleForecastItemIds(owners: OwnerAccess[], today: Date): Promise<string[]> {
    if (owners.length === 0) {
      return [];
    }

    const items = await this.db.client.stockItem.findMany({
      select: { id: true },
      where: {
        AND: [
          toOwnerWhere(owners),
          { OR: [{ forecast_computed_on: null }, { forecast_computed_on: { lt: today } }] },
        ],
        stock_only: false,
      },
    });

    return items.map((item) => item.id);
  }

  // Spec 123 FR 30: totals (period x currency), reasons and categories of the month AND the previous month, one
  // grouped statement over the partial DISCARD index.
  async findWasteGroups(
    owners: OwnerAccess[],
    range: { from: Date; previousFrom: Date; to: Date },
  ): Promise<WasteGroupRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      {
        category_id: null | string;
        count: number;
        currency: null | string;
        items: number;
        period: 'CURRENT' | 'PREVIOUS';
        reason: null | string;
        scope: 'CATEGORY' | 'REASON' | 'TOTAL';
        unpriced: number;
        value: number;
      }[]
    >(Prisma.sql`
      SELECT t."period", t."currency",
        CASE WHEN GROUPING(t."reason") = 0 THEN 'REASON' WHEN GROUPING(t."category_id") = 0 THEN 'CATEGORY' ELSE 'TOTAL' END AS "scope",
        t."reason", t."category_id", COUNT(*)::int AS "count", COUNT(DISTINCT t."item_id")::int AS "items",
        (COUNT(*) FILTER (WHERE t."value_source" = 'NONE'))::int AS "unpriced",
        COALESCE(SUM(t."value_cents"), 0)::int AS "value"
      FROM (
        SELECT CASE WHEN m."created_at" >= ${range.from} THEN 'CURRENT' ELSE 'PREVIOUS' END AS "period",
          m."reason"::text AS "reason", m."currency", m."value_cents", m."value_source"::text AS "value_source",
          m."item_id", i."category_id"
        FROM "stock_movements" m JOIN "stock_items" i ON i."id" = m."item_id"
        WHERE m."type" = 'DISCARD' AND m."created_at" >= ${range.previousFrom} AND m."created_at" < ${range.to}
          AND (${ownerClauses(owners)})
      ) t
      GROUP BY GROUPING SETS (
        (t."period", t."currency"),
        (t."period", t."reason", t."currency"),
        (t."period", t."category_id", t."currency")
      )
    `);

    return rows.map((row) => ({
      categoryId: row.scope === 'CATEGORY' ? row.category_id : undefined,
      count: row.count,
      currency: row.currency,
      items: row.items,
      period: row.period,
      reason: row.scope === 'REASON' ? (row.reason ?? undefined) : undefined,
      scope: row.scope,
      unpriced: row.unpriced,
      valueCents: row.value,
    }));
  }

  async findWasteItems(
    owners: OwnerAccess[],
    range: { from: Date; to: Date },
  ): Promise<WasteItemRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      {
        count: number;
        currency: null | string;
        description: string;
        item_id: string;
        quantity: number;
        reason: string;
        unit: string;
        value: number;
      }[]
    >(Prisma.sql`
      SELECT m."item_id" AS "item_id", i."description" AS "description", i."unit"::text AS "unit",
        m."reason"::text AS "reason", m."currency" AS "currency", COUNT(*)::int AS "count",
        SUM(-m."quantity")::float8 AS "quantity", COALESCE(SUM(m."value_cents"), 0)::int AS "value"
      FROM "stock_movements" m JOIN "stock_items" i ON i."id" = m."item_id"
      WHERE m."type" = 'DISCARD' AND m."created_at" >= ${range.from} AND m."created_at" < ${range.to}
        AND (${ownerClauses(owners)})
      GROUP BY m."item_id", i."description", i."unit", m."reason", m."currency"
    `);

    return rows.map((row) => ({
      count: row.count,
      currency: row.currency,
      description: row.description,
      itemId: row.item_id,
      quantity: row.quantity,
      reason: row.reason,
      unit: row.unit,
      valueCents: row.value,
    }));
  }

  async findWasteRows(itemId: string, since: Date): Promise<WasteRow[]> {
    const rows = await this.db.client.$queryRaw<
      { count: number; currency: null | string; quantity: number; reason: string; value: number }[]
    >(Prisma.sql`
      SELECT m."reason"::text AS "reason", m."currency" AS "currency", COUNT(*)::int AS "count",
        SUM(-m."quantity")::float8 AS "quantity", COALESCE(SUM(m."value_cents"), 0)::int AS "value"
      FROM "stock_movements" m
      WHERE m."item_id" = ${itemId} AND m."type" = 'DISCARD' AND m."created_at" >= ${since}
      GROUP BY 1, 2
    `);

    return rows.map((row) => ({
      count: row.count,
      currency: row.currency ?? undefined,
      quantity: row.quantity,
      reason: row.reason,
      valueCents: row.value,
    }));
  }

  // The forecast of the items (one grouped read, one batched update) and their automatic rows, in one transaction.
  async refreshForecasts(itemIds: string[], today: Date): Promise<void> {
    if (itemIds.length === 0) {
      return;
    }

    await this.db.client.$transaction(async (tx) => syncRestockRows(tx, itemIds, { today }));
  }

  // Spec 123 FR 25: `quantity` null clears the dismissal.
  async findByBarcode(
    owners: OwnerAccess[],
    code: string,
  ): Promise<{ brand_id: string; item: StockItemWithLots }[]> {
    if (owners.length === 0) {
      return [];
    }

    const holders = await this.db.client.stockBrandBarcode.findMany({
      select: { brand: { select: { id: true, item_id: true } } },
      where: {
        code,
        OR: owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
      },
    });
    const items = await this.findByIds(holders.map((holder) => holder.brand.item_id));

    return holders.flatMap((holder) => {
      const item = items.find((candidate) => candidate.id === holder.brand.item_id);

      return item ? [{ brand_id: holder.brand.id, item }] : [];
    });
  }

  async findById(id: string, withForecastRow = false): Promise<null | StockItemWithLots> {
    const item = await this.db.client.stockItem.findUnique({ include: OPEN_LOTS, where: { id } });

    if (!item) {
      return null;
    }

    const [withBrand] = await withBrands(this.db.client, [item], true);

    return withForecastRow ? (await withForecastRows(this.db.client, [withBrand]))[0] : withBrand;
  }

  async findByIds(ids: string[]): Promise<StockItemWithLots[]> {
    if (ids.length === 0) {
      return [];
    }

    const items = await this.db.client.stockItem.findMany({ where: { id: { in: ids } } });
    const lots = await this.db.client.stockLot.findMany({
      orderBy: { id: 'asc' },
      where: { item_id: { in: ids }, quantity: { gt: 0 } },
    });

    return withForecastRows(
      this.db.client,
      await withBrands(
        this.db.client,
        items.map((item) => ({ ...item, lots: lots.filter((lot) => lot.item_id === item.id) })),
        true,
      ),
    );
  }

  async findSnapshots(ids: string[], owners?: OwnerAccess[]): Promise<StockSnapshotRow[]> {
    if (ids.length === 0 || owners?.length === 0) {
      return [];
    }

    return this.db.client.stockItem.findMany({
      select: {
        description: true,
        forecast_empty_date: true,
        forecast_status: true,
        id: true,
        lots: { select: { quantity: true }, where: { quantity: { gt: 0 } } },
        min_quantity: true,
        owner: true,
        owner_id: true,
        unit: true,
      },
      where: { id: { in: ids }, ...(owners ? toOwnerWhere(owners) : {}) },
    });
  }

  // Spec 187 FR 16: the withdrawals of the routine tasks, ONE grouped statement. The month is the requester's local one;
  // movements written before this spec (NULL source) and NONE count as "without value".
  async findRoutineConsumptionValues(
    params: RoutineConsumptionValuesParams,
  ): Promise<RoutineConsumptionValueGroup[]> {
    if (params.taskIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<RoutineConsumptionValueGroup[]>(Prisma.sql`
      SELECT to_char(m."created_at" AT TIME ZONE ${params.timeZone}, 'YYYY-MM') AS "month", m."currency",
             SUM(m."value_cents") FILTER (WHERE m."value_source" IN ('LOT', 'ITEM_LAST'))::bigint AS "value_cents",
             COUNT(*) FILTER (WHERE m."value_source" IS NULL OR m."value_source" = 'NONE')::bigint AS "no_value_count"
      FROM "stock_movements" m
      WHERE m."type" = 'CONSUME' AND m."reason" = 'ROUTINE' AND m."routine_task_id" = ANY(${params.taskIds})
        AND (m."created_at" AT TIME ZONE ${params.timeZone})::date BETWEEN ${params.from}::date AND ${params.to}::date
      GROUP BY 1, 2`);
  }

  async setLeftoverDismissal(lotId: string, quantity: null | number): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const lot = await tx.stockLot.update({
        data:
          quantity === null
            ? { leftover_dismissed_at: null, leftover_dismissed_quantity: null }
            : { leftover_dismissed_at: new Date(), leftover_dismissed_quantity: quantity },
        select: { item_id: true },
        where: { id: lotId },
      });

      // The stored leftover follows the dismissal (the forecast is the only place the warning is read from).
      await recomputeForecasts(tx, [lot.item_id], todayUtc());
    });
  }

  // Spec 124 FR 29: the window is each item's own (116 FR 20), in SQL so the page of owners costs one statement.
  async findExpiringLots(owners: OwnerAccess[], today: string): Promise<ExpiringLotRow[]> {
    if (owners.length === 0) {
      return [];
    }

    const ownerClauses = owners.map(
      (access) =>
        Prisma.sql`(i."owner" = ${access.owner}::"OwnerType" AND i."owner_id" = ${access.ownerId})`,
    );

    return this.db.client.$queryRaw<ExpiringLotRow[]>(Prisma.sql`
      SELECT l."id" AS "lot_id", i."id" AS "item_id", i."description" AS "description",
        l."quantity"::float8 AS "quantity", i."unit"::text AS "unit", loc."name" AS "location",
        i."owner"::text AS "owner", i."owner_id" AS "owner_id", l."expiration_date" AS "expiration_date",
        l."opened_at" AS "opened_at", i."opened_shelf_life_days" AS "opened_shelf_life_days",
        i."warn_days_closed" AS "warn_days_closed", i."warn_days_opened" AS "warn_days_opened"
      FROM "stock_lots" l
      JOIN "stock_items" i ON i."id" = l."item_id"
      LEFT JOIN "stock_locations" loc ON loc."id" = i."location_id"
      WHERE l."quantity" > 0 AND (${Prisma.join(ownerClauses, ' OR ')})
        AND LEAST(
          l."expiration_date",
          CASE WHEN l."opened_at" IS NOT NULL AND i."opened_shelf_life_days" IS NOT NULL
            THEN l."opened_at" + i."opened_shelf_life_days" END
        ) <= ${today}::date + (CASE WHEN l."opened_at" IS NULL THEN i."warn_days_closed" ELSE i."warn_days_opened" END)
      ORDER BY l."id" ASC
    `);
  }

  // One grouped statement over the movements of the period, joined to the owner's items.
  async findFrequentItemIds(owners: OwnerAccess[], since: Date, limit: number): Promise<string[]> {
    if (owners.length === 0) {
      return [];
    }

    const ownerClauses = owners.map(
      (access) =>
        Prisma.sql`(i."owner" = ${access.owner}::"OwnerType" AND i."owner_id" = ${access.ownerId})`,
    );
    const rows = await this.db.client.$queryRaw<{ item_id: string }[]>(Prisma.sql`
      SELECT m."item_id" AS "item_id"
      FROM "stock_movements" m
      JOIN "stock_items" i ON i."id" = m."item_id"
      WHERE m."created_at" >= ${since} AND (${Prisma.join(ownerClauses, ' OR ')})
      GROUP BY m."item_id"
      ORDER BY count(*) DESC, max(m."created_at") DESC, m."item_id" ASC
      LIMIT ${limit}
    `);

    return rows.map((row) => row.item_id);
  }

  // Two statements regardless of the item count: the items, then the open lots of those items.
  async findByOwners(
    owners: OwnerAccess[],
    filter?: StockFilterDatasourceParams,
  ): Promise<StockItemWithLots[]> {
    const items = await this.db.client.stockItem.findMany({
      orderBy: { id: 'asc' },
      where: {
        ...toOwnerWhere(owners),
        ...(filter?.q ? { OR: searchWhere(filter.q) } : {}),
        ...(filter?.category_ids ? { category_id: { in: filter.category_ids } } : {}),
        ...(filter?.location_ids ? { location_id: { in: filter.location_ids } } : {}),
      },
    });

    if (items.length === 0) {
      return [];
    }

    const lots = await this.db.client.stockLot.findMany({
      orderBy: { id: 'asc' },
      where: { item_id: { in: items.map((item) => item.id) }, quantity: { gt: 0 } },
    });

    // Spec 133 NFR: the list loads brands without barcodes (one extra statement).
    return withForecastRows(
      this.db.client,
      await withBrands(
        this.db.client,
        items.map((item) => ({ ...item, lots: lots.filter((lot) => lot.item_id === item.id) })),
        false,
      ),
    );
  }

  async findMovements(
    itemId: string,
    limit: number,
    cursor?: { createdAt: Date; id: string },
  ): Promise<StockMovement[]> {
    return this.db.client.stockMovement.findMany({
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: limit,
      where: {
        item_id: itemId,
        ...(cursor
          ? {
              OR: [
                { created_at: { lt: cursor.createdAt } },
                { created_at: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
    });
  }

  async update(params: UpdateStockDatasourceParams): Promise<StockItemWithLots> {
    const { id, ...data } = params;

    return this.db.client.$transaction(async (tx) => {
      // Spec 118 FR 8: the rows of an item that changes owner stay with the old owner: the ones the user wrote
      // (manual and edited) become text rows, the AUTO ones are removed by the sync below.
      if (data.owner !== undefined) {
        await tx.$executeRaw(Prisma.sql`
          UPDATE "stock_shopping_list_rows" r
          SET "description" = LEFT(i."description", 100), "unit" = i."unit", "item_id" = NULL,
            "estimated_unit_price_cents" = NULLIF((
              SELECT b."estimated_unit_price_cents" FROM "stock_item_brands" b
              WHERE b."item_id" = i."id" AND b."archived_at" IS NULL
              ORDER BY b."updated_at" DESC LIMIT 1
            ), 0), "origin" = 'MANUAL', "updated_at" = now()
          FROM "stock_items" i
          WHERE r."item_id" = i."id" AND i."id" = ${id} AND r."origin" IN ('MANUAL', 'AUTO_EDITED')
        `);
      }

      await tx.stockItem.update({ data, where: { id } });

      // Spec 133 FR 20: the barcodes follow the item to its new owner.
      if (data.owner !== undefined && data.owner_id !== undefined) {
        await tx.stockBrandBarcode.updateMany({
          data: { owner: data.owner, owner_id: data.owner_id },
          where: { brand: { item_id: id } },
        });
      }

      await syncRestockRows(tx, [id]);

      return readItem(tx, id);
    });
  }
}
