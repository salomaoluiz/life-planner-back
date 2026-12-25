export interface IStockDemandDatasource {
  replaceForSources(
    sources: { source_id: string; source_type: string }[],
    rows: StockDemandRowDatasource[],
  ): Promise<{ touched_item_ids: string[] }>;
}
export interface StockDemandRowDatasource {
  daily_quantity: number;
  item_id: string;
  source_id: string;
  source_type: string;
  unit: string;
  until: null | string;
}
