import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import {
  IStockDemandDatasource,
  StockDemandRowDatasource,
} from '@stock/data/repository/datasource/IStockDemandDatasource';

function sourcesSql(sources: { source_id: string; source_type: string }[]): Prisma.Sql {
  return Prisma.join(
    sources.map(
      (source) => Prisma.sql`(${source.source_type}::"StockDemandSource", ${source.source_id})`,
    ),
  );
}

// Spec 186: the scheduled demand rows (what the sources, routine tasks, expect to consume per day).
@Injectable()
export class StockDemandDatasource implements IStockDemandDatasource {
  constructor(private readonly db: Database) {}

  async replaceForSources(
    sources: { source_id: string; source_type: string }[],
    rows: StockDemandRowDatasource[],
  ): Promise<{ touched_item_ids: string[] }> {
    if (sources.length === 0) {
      return { touched_item_ids: [] };
    }

    const client = this.db.client;
    const old = await client.$queryRaw<{ item_id: string }[]>(Prisma.sql`
      SELECT DISTINCT "item_id" FROM "stock_scheduled_demands"
      WHERE ("source_type", "source_id") IN (${sourcesSql(sources)})`);

    await client.$executeRaw(
      rows.length === 0
        ? Prisma.sql`
          DELETE FROM "stock_scheduled_demands"
          WHERE ("source_type", "source_id") IN (${sourcesSql(sources)})`
        : Prisma.sql`
          DELETE FROM "stock_scheduled_demands"
          WHERE ("source_type", "source_id") IN (${sourcesSql(sources)})
            AND ("item_id", "source_type", "source_id") NOT IN (${Prisma.join(
              rows.map(
                (row) =>
                  Prisma.sql`(${row.item_id}, ${row.source_type}::"StockDemandSource", ${row.source_id})`,
              ),
            )})`,
    );

    if (rows.length > 0) {
      await client.$executeRaw(Prisma.sql`
        INSERT INTO "stock_scheduled_demands"
          ("item_id", "source_type", "source_id", "unit", "daily_quantity", "until", "updated_at")
        VALUES ${Prisma.join(
          rows.map(
            (row) =>
              Prisma.sql`(${row.item_id}, ${row.source_type}::"StockDemandSource", ${row.source_id}, ${row.unit}::"StockUnit", ${row.daily_quantity}, ${row.until}::date, now())`,
          ),
        )}
        ON CONFLICT ("item_id", "source_type", "source_id") DO UPDATE SET
          "unit" = EXCLUDED."unit",
          "daily_quantity" = EXCLUDED."daily_quantity",
          "until" = EXCLUDED."until",
          "updated_at" = now()`);
    }

    return {
      touched_item_ids: [
        ...new Set([...old.map((row) => row.item_id), ...rows.map((row) => row.item_id)]),
      ],
    };
  }
}
