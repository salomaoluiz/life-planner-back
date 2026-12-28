import {
  OwnerType,
  StockBrandBarcode,
  StockItem,
  StockItemBrand,
  StockLot,
  StockMovement,
  StockMovementReason,
  StockMovementType,
  StockUnit,
} from '@db/client';
import { ExpiringLotRow } from '@stock/domain/entity/ExpiringLot';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { DayMovements } from '@stock/domain/service/ConsumptionForecast';
import { WasteGroupRow, WasteItemRow } from '@stock/domain/service/WasteReport';
import { WasteRow } from '@stock/domain/service/WasteSummary';

export interface CreateStockDatasourceParams {
  brand: NewBrandDatasourceParams;
  category_id?: string;
  description: string;
  first_lot?: Omit<NewLotDatasourceParams, 'brand_id'>;
  ideal_quantity?: number;
  location_id?: string;
  min_quantity?: number;
  notes?: string;
  opened_shelf_life_days?: number;
  owner: OwnerType;
  owner_id: string;
  quick_step?: number;
  shopping_list_id?: string;
  stock_only: boolean;
  unit: StockUnit;
  user_id: string;
  warn_days_closed: number;
  warn_days_opened: number;
}
export interface DeleteByOwnerStockDatasourceParams {
  owner: OwnerType;
  owner_id: string;
}
export interface ExistsStockDatasourceParams {
  owner: OwnerType;
  owner_id: string;
}
// Spec 186: one lot step of a routine consumption; `quantity` is positive (the movement stores it negative).
export interface GesturePlanDatasource {
  create: MovementOperationDatasource[];
  delete_lot_ids: string[];
  lot_updates: { id: string; opened_at?: null; quantity?: number }[];
}
export type GesturePlannerDatasource = (context: {
  brands: StockBrandRow[];
  foreign_lot_ids: string[];
  item: StockItem;
  later_lot_ids: string[];
  lots: StockLot[];
  movements: StockMovement[];
}) => GesturePlanDatasource;
export interface MovementOperationDatasource {
  lot: { create: NewLotDatasourceParams } | { id: string };
  movement?: {
    currency?: string;
    note?: string;
    quantity: number;
    reason?: StockMovementReason;
    type: StockMovementType;
    unit_price_cents?: number;
  };
  update?: {
    currency?: string;
    opened_at?: Date | null;
    quantity?: number;
    unit_price_cents?: number;
  };
}
export interface NewBrandDatasourceParams {
  barcode?: string;
  description?: string;
  estimated_unit_price_cents?: number;
  is_default?: boolean;
  name: string;
}
export interface NewLotDatasourceParams {
  brand_id: string;
  currency?: string;
  expiration_date?: Date;
  opened_at?: Date;
  purchase_date?: Date;
  quantity: number;
  unit_price_cents?: number;
}
export interface RoutineConsumeOperationDatasource {
  item_id: string;
  lot_id: string;
  new_lot_quantity: number;
  quantity: number;
}
export interface RoutineConsumptionParams {
  gesture_id: string;
  item_ids: string[];
  // Receives the locked items with ALL their lots (quantity 0 included) and brands without barcodes.
  planner: (items: StockItemWithLots[]) => RoutineConsumeOperationDatasource[];
  routine_mark_id: string;
  routine_task_id: string;
  user_id: string;
}
export interface RoutineRevertContext {
  items: StockItemWithLots[];
  movements: StockMovement[];
}
export interface StockFilterDatasourceParams {
  category_ids?: string[];
  location_ids?: string[];
  q?: string;
}
// `forecast_row`: the FORECAST row of the item on its list (spec 123), attached by the reads that return items.
// `brands`: filled by the reads that return items (list: without barcodes; detail and writes: with them).
export type StockBrandRow = { barcodes?: StockBrandBarcode[] } & StockItemBrand;
export type StockItemWithLots = {
  brands?: StockBrandRow[];
  forecast_row?: { list_id: string; quantity: { toString(): string } } | null;
  lots: StockLot[];
} & StockItem;
export type StockSnapshotRow = {
  lots: { quantity: { toString(): string } }[];
} & Pick<
  StockItem,
  | 'description'
  | 'forecast_empty_date'
  | 'forecast_status'
  | 'id'
  | 'min_quantity'
  | 'owner_id'
  | 'owner'
  | 'unit'
>;
// Receives the locked item and ALL its lots (quantity 0 included).
export type MovementPlannerDatasource = (
  item: StockItem,
  lots: StockLot[],
  brands: StockBrandRow[],
  createdBrandId?: string,
) => MovementOperationDatasource[];
// `undefined` = unchanged (Prisma no-op), `null` = set NULL.
export interface IStockDatasource {
  // Spec 186: locks the items in id order (ONE statement), reads them with lots and brands, updates the touched lots, writes ONE
  // `createMany` of CONSUME/ROUTINE movements and syncs the restock rows. Returns the items as they are after the commit.
  applyGestureChange(
    gestureId: string,
    userId: string,
    planner: GesturePlannerDatasource,
  ): Promise<null | StockItemWithLots>;
  applyMovement(
    itemId: string,
    userId: string,
    planner: MovementPlannerDatasource,
    options?: { client_id?: string; gesture_id?: string; new_brand?: NewBrandDatasourceParams },
  ): Promise<{ item: StockItemWithLots; movements: StockMovement[]; replayed: boolean } | null>;
  applyRoutineConsumption(params: RoutineConsumptionParams): Promise<StockItemWithLots[]>;
  create(params: CreateStockDatasourceParams): Promise<StockItemWithLots>;
  delete(id: string): Promise<void>;
  // Rows deleted; idempotent.
  deleteByOwner(params: DeleteByOwnerStockDatasourceParams): Promise<number>;
  exists(params: ExistsStockDatasourceParams): Promise<boolean>;
  findByBarcode(
    owners: OwnerAccess[],
    code: string,
  ): Promise<{ brand_id: string; item: StockItemWithLots }[]>;
  findById(id: string, withForecastRow?: boolean): Promise<null | StockItemWithLots>;
  findByIds(ids: string[]): Promise<StockItemWithLots[]>;
  // Spec 186: ONE `findMany` with the lot quantities (no brands, no forecast row).
  // Spec 186: the items of the owner whose name key (`lower(immutable_unaccent(trim(description)))`) matches one of `names`, ONE raw read.
  findByLotId(lotId: string): Promise<null | StockItemWithLots>;
  findByNameKeys(
    owner: OwnerType,
    ownerId: string,
    names: string[],
  ): Promise<{ description: string; id: string; unit: StockUnit }[]>;
  findByOwners(
    owners: OwnerAccess[],
    filter?: StockFilterDatasourceParams,
  ): Promise<StockItemWithLots[]>;
  findSnapshots(ids: string[], owners?: OwnerAccess[]): Promise<StockSnapshotRow[]>;
  // Spec 124 FR 29: lots with quantity > 0 whose effective expiration is inside the item's window (or past), one statement.
  findExpiringLots(owners: OwnerAccess[], today: string): Promise<ExpiringLotRow[]>;
  findFirstDiscardDate(owners: OwnerAccess[]): Promise<Date | null>;
  findFrequentItemIds(owners: OwnerAccess[], since: Date, limit: number): Promise<string[]>;
  findMovementDays(itemId: string, today: Date, windowDays: number): Promise<DayMovements[]>;
  findMovements(
    itemId: string,
    limit: number,
    cursor?: { createdAt: Date; id: string },
  ): Promise<StockMovement[]>;
  findStaleForecastItemIds(owners: OwnerAccess[], today: Date): Promise<string[]>;
  findWasteGroups(
    owners: OwnerAccess[],
    range: { from: Date; previousFrom: Date; to: Date },
  ): Promise<WasteGroupRow[]>;
  findWasteItems(owners: OwnerAccess[], range: { from: Date; to: Date }): Promise<WasteItemRow[]>;
  findWasteRows(itemId: string, since: Date): Promise<WasteRow[]>;
  refreshForecasts(itemIds: string[], today: Date): Promise<void>;
  // Spec 186: the movements of the gesture with reason ROUTINE (any user), the locked items and the lot updates the planner
  // answers; the movements are deleted. Nothing happens (empty answer) when the gesture has no such movement.
  revertRoutineGesture(
    gestureId: string,
    planner: (context: RoutineRevertContext) => { id: string; quantity: number }[],
  ): Promise<RoutineRevertContext>;
  // Spec 187: ONE grouped statement over the ROUTINE consumption movements of the tasks, by month and currency.
  findRoutineConsumptionValues(
    params: RoutineConsumptionValuesParams,
  ): Promise<RoutineConsumptionValueGroup[]>;
  setLeftoverDismissal(lotId: string, quantity: null | number): Promise<void>;
  update(params: UpdateStockDatasourceParams): Promise<StockItemWithLots>;
}
export interface RoutineConsumptionValueGroup {
  currency: null | string;
  month: string;
  no_value_count: bigint | number;
  value_cents: bigint | null | number;
}
export interface RoutineConsumptionValuesParams {
  // Inclusive local calendar days (YYYY-MM-DD) in `timeZone`.
  from: string;
  taskIds: string[];
  timeZone: string;
  to: string;
}
export interface UpdateStockDatasourceParams {
  category_id?: null | string;
  description?: string;
  id: string;
  ideal_quantity?: null | number;
  location_id?: null | string;
  min_quantity?: null | number;
  notes?: null | string;
  opened_shelf_life_days?: null | number;
  owner?: OwnerType;
  owner_id?: string;
  quick_step?: null | number;
  shopping_list_id?: null | string;
  stock_only?: boolean;
  unit?: StockUnit;
  warn_days_closed?: number;
  warn_days_opened?: number;
}
