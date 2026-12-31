import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ExpiringLot } from '@stock/domain/entity/ExpiringLot';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import StockEntity, { StockUnits } from '@stock/domain/entity/StockEntity';
import StockMovementEntity, {
  StockMovementReasons,
  StockMovementTypes,
} from '@stock/domain/entity/StockMovementEntity';
import { DayMovements } from '@stock/domain/service/ConsumptionForecast';
import { WasteGroupRow, WasteItemRow } from '@stock/domain/service/WasteReport';
import { WasteRow } from '@stock/domain/service/WasteSummary';

export interface NewBrandParams {
  barcode?: string;
  description?: string;
  estimatedUnitPriceCents?: number;
  // The "Sem marca" brand of an item created without one.
  isDefault?: boolean;
  name: string;
}
export interface NewLotParams {
  brandId: string;
  currency?: string;
  expirationDate?: Date;
  openedAt?: Date;
  purchaseDate?: Date;
  quantity: number;
  unitPriceCents?: number;
}

// One step of a movement: touch a lot (existing or new) and/or record a movement on it.
export interface MovementOperation {
  lot: { create: NewLotParams } | { id: string };
  // `unitPriceCents` + `currency`: the price of an ENTRY (spec 123 FR 26). The value of a DISCARD is resolved by the
  // datasource when it writes the movement (FR 27).
  movement?: {
    currency?: string;
    note?: string;
    quantity: number;
    reason?: StockMovementReasons;
    type: StockMovementTypes;
    unitPriceCents?: number;
  };
  update?: { currency?: string; openedAt?: Date; quantity?: number; unitPriceCents?: number };
}

// Spec 186: one lot step of a routine consumption; `quantity` is positive, `newLotQuantity` what the lot keeps.
export interface RoutineConsumeOperation {
  itemId: string;
  lotId: string;
  newLotQuantity: number;
  quantity: number;
}
export interface RoutineConsumptionInput {
  gestureId: string;
  itemIds: string[];
  // Runs inside the item lock with every lot of the items; throwing writes nothing.
  planner: (items: StockEntity[]) => RoutineConsumeOperation[];
  routineMarkId: string;
  routineTaskId: string;
  userId: string;
}
export interface RoutineConsumptionValueGroup {
  currency: string;
  month: string;
  // Movements without a value (no lot price, no last price, or written before spec 187).
  noValueCount: number;
  valueCents: number;
}
export interface RoutineConsumptionValuesParams {
  from: string;
  taskIds: string[];
  timeZone: string;
  to: string;
}
export interface RoutineRevertResult {
  // The items of the gesture as they are after the revert (empty when the gesture has no routine movement).
  items: StockEntity[];
  restored: { itemId: string; lotId: string; quantity: number }[];
}

// Runs inside the item lock with EVERY lot of the item (quantity 0 included). Throwing aborts without writing.
export type IStockRepository = {
  // Deletes the movements of the gesture and applies the plan in ONE transaction under the item lock.
  // `undefined` when the requester has no such gesture. Throwing in the planner writes nothing.
  applyGestureChange(
    gestureId: string,
    userId: string,
    planner: GesturePlanner,
  ): Promise<{ item: StockEntity } | undefined>;
  // The item with all lots (quantity > 0) after the commit; `undefined` when the item no longer exists.
  // `replayed`: the `clientId` was already applied (spec 117 FR 21): nothing was written, the stored result is returned.
  applyMovement(
    itemId: string,
    userId: string,
    planner: MovementPlanner,
    options?: MovementOptions,
  ): Promise<
    { item: StockEntity; movements: StockMovementEntity[]; replayed: boolean } | undefined
  >;
  // Spec 186: ONE lock statement (items in id order), ONE read, the lot updates and ONE `createMany` of ROUTINE movements, joining
  // the ambient transaction. Returns the items after the commit.
  applyRoutineConsumption(input: RoutineConsumptionInput): Promise<{ items: StockEntity[] }>;
  // Item, first lot and ENTRY movement in one transaction.
  create(params: CreateStockRepositoryParams): Promise<StockEntity>;
  delete(id: string): Promise<void>;
  // Deletes every item of the owner (lots and movements cascade). Idempotent; returns the rows deleted.
  deleteByOwner(access: OwnerAccess): Promise<number>;
  existsByOwner(access: OwnerAccess): Promise<boolean>;
  // `withForecastRow` adds the FORECAST row of the item (one more statement; only the detail needs it).
  findById(id: string, withForecastRow?: boolean): Promise<StockEntity | undefined>;
  // Spec 133 FR 20/21: the items (with their brands) that hold the code in any of the owners, with the brand that owns it.
  findByBarcode(
    owners: OwnerAccess[],
    code: string,
  ): Promise<{ brandId: string; item: StockEntity }[]>;
  // Spec 186: the items of the owner whose name key (lowercase, no accents, trimmed) matches one of `names`, ONE raw read.
  findByNameKeys(
    owner: OwnerType,
    ownerId: string,
    names: string[],
  ): Promise<{ description: string; id: string; unit: StockUnits }[]>;
  // The item (open lots only) that owns the lot.
  findByLotId(lotId: string): Promise<StockEntity | undefined>;
  // The items (open lots only) in the order of `ids`; unknown ids are skipped.
  findByIds(ids: string[]): Promise<StockEntity[]>;
  // Spec 186: the light read the routine task form and the forecast need, ONE `findMany`; `owners` limits it to readable items.
  findSnapshots(ids: string[], owners?: OwnerAccess[]): Promise<StockSnapshot[]>;
  // Spec 117 FR 28: item ids ranked by movement count since `since` (ties by latest movement).
  // Spec 124 FR 29: the lots of these owners inside their item's warning window, expired ones included.
  findExpiringLots(owners: OwnerAccess[], today: string): Promise<ExpiringLot[]>;
  findFrequentItemIds(owners: OwnerAccess[], since: Date, limit: number): Promise<string[]>;
  // Newest first; the caller asks for `limit + 1` rows to know whether another page exists.
  findByOwners(owners: OwnerAccess[], filter?: StockFilter): Promise<StockEntity[]>;
  // Spec 123 FR 19: the per-day consumption and net change of the item over the last `windowDays` days.
  findMovementDays(itemId: string, today: Date, windowDays: number): Promise<DayMovements[]>;
  // Spec 123 FR 32: the item's discards since `since`, grouped by reason and currency (one query).
  findMovements(
    itemId: string,
    limit: number,
    cursor?: { createdAt: Date; id: string },
  ): Promise<StockMovementEntity[]>;
  // Spec 123 FR 30: the date of the first discard of the owners (the earliest month of the Waste screen).
  findFirstDiscardDate(owners: OwnerAccess[]): Promise<Date | null>;
  // Totals, reasons and categories of the month and the previous month in ONE grouped statement.
  findWasteGroups(
    owners: OwnerAccess[],
    range: { from: Date; previousFrom: Date; to: Date },
  ): Promise<WasteGroupRow[]>;
  findWasteItems(owners: OwnerAccess[], range: { from: Date; to: Date }): Promise<WasteItemRow[]>;
  findWasteRows(itemId: string, since: Date): Promise<WasteRow[]>;
  // Spec 123 FR 14: ids of the owners' items (not stock-only) whose forecast was not computed today.
  findStaleForecastItemIds(owners: OwnerAccess[], today: Date): Promise<string[]>;
  // Recomputes the forecast and the automatic rows of the items in one transaction.
  refreshForecasts(itemIds: string[], today: Date): Promise<void>;
  // Spec 186: deletes the ROUTINE movements of the gesture (any user) and puts the quantities back, joining the ambient
  // transaction. `guard` sees the locked items before anything is written and may throw. Idempotent: no movement, no change.
  revertRoutineGesture(
    gestureId: string,
    guard?: (items: StockEntity[]) => void,
  ): Promise<RoutineRevertResult>;
  // Spec 187: the value of the routine CONSUME movements of the tasks, grouped by local month and currency (ONE statement).
  findRoutineConsumptionValues(
    params: RoutineConsumptionValuesParams,
  ): Promise<RoutineConsumptionValueGroup[]>;
  // Spec 123 FR 25: stores (or, with null, clears) the dismissed leftover of the lot.
  setLeftoverDismissal(lotId: string, quantity: null | number): Promise<void>;
  update(params: UpdateStockRepositoryParams): Promise<StockEntity>;
};
// Spec 186: an item with its total quantity (every lot) and the stored forecast, owner included.
export interface StockSnapshot {
  description: string;
  forecastEmptyDate?: Date;
  forecastStatus?: 'INSUFFICIENT_DATA' | 'NO_CONSUMPTION' | 'OK' | 'SCHEDULED';
  id: string;
  minQuantity?: number;
  owner: OwnerType;
  ownerId: string;
  quantity: number;
  unit: StockUnits;
}
// Spec 117 FR 8/9: what a gesture change sees, inside the item lock.
export interface GestureContext {
  // Lots with a movement outside the gesture at/after it started (a later movement touched them).
  laterLotIds: string[];
  // The item with EVERY lot (quantity 0 included).
  item: StockEntity;
  // Lots that have any movement outside the gesture (so the gesture did not create them).
  foreignLotIds: string[];
  movements: StockMovementEntity[];
}
export interface GesturePlan {
  // New movements (they keep the gesture id).
  create: MovementOperation[];
  deleteLotIds: string[];
  lotUpdates: { id: string; openedAt?: null; quantity?: number }[];
}
export type GesturePlanner = (context: GestureContext) => GesturePlan;
export interface MovementOptions {
  clientId?: string;
  gestureId?: string;
  newBrand?: NewBrandParams;
}
// `createdBrandId`: the brand created from `MovementOptions.newBrand` inside the same transaction.
export type MovementPlanner = (item: StockEntity, createdBrandId?: string) => MovementOperation[];
export interface StockFilter {
  categoryIds?: string[];
  locationIds?: string[];
  // Spec 133 FR 29: matches the item description, brand name/description and barcodes.
  q?: string;
}

interface CreateStockRepositoryParams {
  brand: NewBrandParams;
  categoryId?: string;
  description: string;
  firstLot?: Omit<NewLotParams, 'brandId'>;
  idealQuantity?: number;
  locationId?: string;
  minQuantity?: number;
  notes?: string;
  openedShelfLifeDays?: number;
  owner: OwnerType;
  ownerId: string;
  quickStep?: number;
  shoppingListId?: string;
  stockOnly: boolean;
  unit: StockUnits;
  userId: string;
  warnDaysClosed: number;
  warnDaysOpened: number;
}
// `undefined` = unchanged, `null` = clear the column.
interface UpdateStockRepositoryParams {
  categoryId?: null | string;
  description?: string;
  id: string;
  idealQuantity?: null | number;
  locationId?: null | string;
  minQuantity?: null | number;
  notes?: null | string;
  openedShelfLifeDays?: null | number;
  owner?: OwnerType;
  ownerId?: string;
  quickStep?: null | number;
  shoppingListId?: null | string;
  stockOnly?: boolean;
  unit?: StockUnits;
  warnDaysClosed?: number;
  warnDaysOpened?: number;
}

export { CreateStockRepositoryParams, UpdateStockRepositoryParams };
