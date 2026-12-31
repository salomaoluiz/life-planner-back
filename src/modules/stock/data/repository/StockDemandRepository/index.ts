import { Inject, Injectable } from '@nestjs/common';

import { IStockDemandDatasource } from '@stock/data/repository/datasource/IStockDemandDatasource';
import { DemandRow, DemandSource, IStockDemandRepository } from '@stock/domain/repository';

@Injectable()
export class StockDemandRepository implements IStockDemandRepository {
  constructor(
    @Inject('IStockDemandDatasource') private readonly datasource: IStockDemandDatasource,
  ) {}

  async replaceForSources(
    sources: DemandSource[],
    rows: DemandRow[],
  ): Promise<{ touchedItemIds: string[] }> {
    const result = await this.datasource.replaceForSources(
      sources.map((source) => ({ source_id: source.sourceId, source_type: source.sourceType })),
      rows.map((row) => ({
        daily_quantity: row.dailyQuantity,
        item_id: row.itemId,
        source_id: row.sourceId,
        source_type: row.sourceType,
        unit: row.unit,
        until: row.until,
      })),
    );

    return { touchedItemIds: result.touched_item_ids };
  }
}
