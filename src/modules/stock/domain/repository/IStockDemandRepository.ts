import { StockUnits } from '@stock/domain/entity/StockEntity';

// Spec 186: the kind of source behind a scheduled demand (a routine task today).
export interface DemandRow {
  // Expected quantity per day, in `unit` (6 decimals).
  dailyQuantity: number;
  itemId: string;
  sourceId: string;
  sourceType: StockDemandSourceType;
  unit: StockUnits;
  // Last day the demand counts (`YYYY-MM-DD`); null = open ended.
  until: null | string;
}
export interface DemandSource {
  sourceId: string;
  sourceType: StockDemandSourceType;
}
export interface IStockDemandRepository {
  // Makes `rows` the complete set of demand rows of `sources`: ONE read of the old rows, ONE raw DELETE of the rows that are no
  // longer wanted and ONE raw upsert of the new ones. `touchedItemIds` = old items plus new items (their forecast must be recomputed).
  replaceForSources(
    sources: DemandSource[],
    rows: DemandRow[],
  ): Promise<{ touchedItemIds: string[] }>;
}
export type StockDemandSourceType = 'ROUTINE_TASK';
