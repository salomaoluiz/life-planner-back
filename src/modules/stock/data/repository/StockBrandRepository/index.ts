import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import { assertBarcodeFree, insertBrand } from '@stock/data/datasource/BrandSync';
import { syncRestockRows } from '@stock/data/datasource/RestockSync';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import {
  GroupCandidates,
  IStockBrandRepository,
  MergeItemsParams,
  NewBrandParams,
  SplitBrandParams,
  UpdateBrandParams,
} from '@stock/domain/repository';
import { PricePoint } from '@stock/domain/service/BrandPrices';

type Tx = Prisma.TransactionClient;

const SIMILARITY = 0.5;
const COSINE = 0.85;

// `undefined` = unchanged; archiving stamps the date, reactivating clears it.
function archivedAt(archived?: boolean): Date | null | undefined {
  if (archived === undefined) {
    return undefined;
  }

  return archived ? new Date() : null;
}
function hasMovedBarcode(update: UpdateBrandParams) {
  return (update.addBarcodes?.length ?? 0) > 0;
}
async function lockItems(tx: Tx, ids: string[]) {
  const sorted = [...ids].sort();

  return tx.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT "id" FROM "stock_items" WHERE "id" IN (${Prisma.join(sorted)}) ORDER BY "id" FOR UPDATE`,
  );
}
function toDatasourceBrand(brand: NewBrandParams) {
  return {
    barcode: brand.barcode,
    description: brand.description,
    estimated_unit_price_cents: brand.estimatedUnitPriceCents,
    is_default: brand.isDefault,
    name: brand.name,
  };
}

// Spec 133: brand writes, prices, group candidates, merge and split. Merge and split touch many tables, so they
// run in ONE transaction with the items locked in id order and the restock/forecast sync inside it.
@Injectable()
export class StockBrandRepository implements IStockBrandRepository {
  constructor(private readonly db: Database) {}

  async countLots(brandId: string): Promise<number> {
    return this.db.client.stockLot.count({ where: { brand_id: brandId } });
  }

  async create(itemId: string, params: NewBrandParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const item = await tx.stockItem.findUniqueOrThrow({
        select: { id: true, owner: true, owner_id: true },
        where: { id: itemId },
      });

      await insertBrand(tx, item, toDatasourceBrand(params));
    });
  }

  async delete(brandId: string): Promise<void> {
    await this.db.client.stockItemBrand.deleteMany({ where: { id: brandId } });
  }

  async dismissGroup(access: OwnerAccess, key: string): Promise<void> {
    await this.db.client.stockGroupDismissal.upsert({
      create: { item_ids_hash: key, owner: access.owner as OwnerType, owner_id: access.ownerId },
      update: {},
      where: {
        owner_owner_id_item_ids_hash: {
          item_ids_hash: key,
          owner: access.owner as OwnerType,
          owner_id: access.ownerId,
        },
      },
    });
  }

  async findDismissedKeys(access: OwnerAccess): Promise<string[]> {
    const rows = await this.db.client.stockGroupDismissal.findMany({
      select: { item_ids_hash: true },
      where: { owner: access.owner as OwnerType, owner_id: access.ownerId },
    });

    return rows.map((row) => row.item_ids_hash);
  }

  async findGroupCandidates(access: OwnerAccess): Promise<GroupCandidates> {
    const items = await this.db.client.$queryRaw<
      {
        description: string;
        id: string;
        ideal: null | number;
        min: null | number;
        quantity: number;
        unit: string;
      }[]
    >(Prisma.sql`
      SELECT i."id", i."description", i."unit"::text AS "unit", i."min_quantity"::float8 AS "min",
        i."ideal_quantity"::float8 AS "ideal",
        COALESCE((SELECT SUM(l."quantity") FROM "stock_lots" l WHERE l."item_id" = i."id"), 0)::float8 AS "quantity"
      FROM "stock_items" i
      WHERE i."owner" = ${access.owner}::"OwnerType" AND i."owner_id" = ${access.ownerId}
      ORDER BY i."id"
    `);
    const pairs = await this.db.client.$queryRaw<{ a: string; b: string }[]>(Prisma.sql`
      WITH names AS (
        SELECT "id", "unit", "name_embedding", immutable_unaccent(lower("description")) AS "name"
        FROM "stock_items"
        WHERE "owner" = ${access.owner}::"OwnerType" AND "owner_id" = ${access.ownerId}
      )
      SELECT a."id" AS "a", b."id" AS "b"
      FROM names a JOIN names b ON a."id" < b."id" AND a."unit" = b."unit"
      WHERE GREATEST(similarity(a."name", b."name"), word_similarity(a."name", b."name"), word_similarity(b."name", a."name")) >= ${SIMILARITY}
        OR (length(split_part(a."name", ' ', 1)) >= 4 AND split_part(a."name", ' ', 1) = split_part(b."name", ' ', 1))
        OR (a."name_embedding" IS NOT NULL AND b."name_embedding" IS NOT NULL
          AND 1 - (a."name_embedding" <=> b."name_embedding") >= ${COSINE})
    `);

    return {
      items: items.map((item) => ({
        id: item.id,
        idealQuantity: item.ideal ?? undefined,
        minQuantity: item.min ?? undefined,
        name: item.description,
        owner: access.owner,
        ownerId: access.ownerId,
        quantity: item.quantity,
        unit: item.unit,
      })),
      pairs: pairs.map((pair) => [pair.a, pair.b]),
    };
  }

  async findLastPurchaseDates(itemId: string): Promise<Map<string, Date>> {
    const rows = await this.db.client.stockPriceHistory.groupBy({
      _max: { date: true },
      by: ['brand_id'],
      where: { item_id: itemId },
    });

    return new Map(
      rows.flatMap((row) => (row._max.date ? [[row.brand_id, row._max.date] as const] : [])),
    );
  }

  async findPricePoints(itemIds: string[], since: Date): Promise<PricePoint[]> {
    if (itemIds.length === 0) {
      return [];
    }

    const [rows, items] = await Promise.all([
      this.db.client.stockPriceHistory.findMany({
        include: { market: { select: { name: true } } },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        where: { date: { gte: since }, item_id: { in: itemIds } },
      }),
      this.db.client.stockItem.findMany({
        select: { id: true, unit: true },
        where: { id: { in: itemIds } },
      }),
    ]);
    // Spec 137 FR 15: a price per unit is never compared with a price per kg.
    const units = new Map(items.map((item) => [item.id, item.unit]));

    return rows
      .filter((row) => units.get(row.item_id) === row.unit)
      .map((row) => ({
        brandId: row.brand_id,
        date: row.date,
        marketId: row.market_id,
        marketName: row.market.name,
        unitPriceCents: row.unit_price_cents,
      }));
  }

  async groupKey(itemIds: string[]): Promise<string> {
    const sorted = [...itemIds].sort().join(',');
    const [row] = await this.db.client.$queryRaw<{ key: string }[]>(
      Prisma.sql`SELECT md5(${sorted}) AS "key"`,
    );

    return row.key;
  }

  async merge(params: MergeItemsParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const ids = [params.targetItemId, ...params.sourceItemIds];
      const locked = await lockItems(tx, ids);

      if (locked.length !== ids.length) {
        throw new NotFoundException('Item not found');
      }

      const target = await tx.stockItem.findUniqueOrThrow({ where: { id: params.targetItemId } });
      const sources = await tx.stockItem.findMany({ where: { id: { in: params.sourceItemIds } } });

      if (
        sources.some(
          (source) => source.owner !== target.owner || source.owner_id !== target.owner_id,
        )
      ) {
        throw new UnprocessableEntityException({
          code: 'MERGE_OWNER_MISMATCH',
          message: 'The items belong to different owners',
        });
      }

      if (sources.some((source) => source.unit !== target.unit)) {
        throw new UnprocessableEntityException({
          code: 'MERGE_UNIT_MISMATCH',
          message: 'The items have different units',
        });
      }

      for (const source of sources) {
        await this.moveBrands(tx, source, params.targetItemId);
        await this.repointShoppingRows(tx, source.id, params.targetItemId);
        await tx.stockLot.updateMany({
          data: { item_id: params.targetItemId },
          where: { item_id: source.id },
        });
        await tx.stockMovement.updateMany({
          data: { item_id: params.targetItemId },
          where: { item_id: source.id },
        });
        await tx.stockPriceHistory.updateMany({
          data: { item_id: params.targetItemId },
          where: { item_id: source.id },
        });
        await tx.stockPurchaseRow.updateMany({
          data: { item_id: params.targetItemId },
          where: { item_id: source.id },
        });
        await tx.stockRestockDismissal.deleteMany({ where: { item_id: source.id } });
      }

      await tx.stockItem.deleteMany({ where: { id: { in: params.sourceItemIds } } });
      await tx.stockItem.update({
        data: {
          description: params.name,
          ideal_quantity: params.idealQuantity,
          min_quantity: params.minQuantity,
        },
        where: { id: params.targetItemId },
      });
      // Recomputes the forecast and the automatic rows of the target (the merged quantity may lift the need).
      await syncRestockRows(tx, [params.targetItemId], { clearDismissal: true });
    });
  }

  async split(params: SplitBrandParams): Promise<string> {
    return this.db.client.$transaction(async (tx) => {
      const locked = await lockItems(tx, [params.itemId]);

      if (locked.length === 0) {
        throw new NotFoundException('Item not found');
      }

      const item = await tx.stockItem.findUniqueOrThrow({ where: { id: params.itemId } });
      const brand = await tx.stockItemBrand.findFirst({
        where: { id: params.brandId, item_id: params.itemId },
      });

      if (!brand) {
        throw new NotFoundException('Brand not found');
      }

      const activeCount = await tx.stockItemBrand.count({
        where: { archived_at: null, item_id: params.itemId },
      });

      if (activeCount < 2 && !brand.archived_at) {
        throw new UnprocessableEntityException({
          code: 'LAST_BRAND',
          message: 'The last brand cannot be split',
        });
      }

      const created = await tx.stockItem.create({
        data: {
          category_id: item.category_id,
          description: params.name ?? item.description,
          location_id: item.location_id,
          notes: item.notes,
          opened_shelf_life_days: item.opened_shelf_life_days,
          owner: item.owner,
          owner_id: item.owner_id,
          quick_step: item.quick_step,
          shopping_list_id: item.shopping_list_id,
          stock_only: item.stock_only,
          unit: item.unit,
          warn_days_closed: item.warn_days_closed,
          warn_days_opened: item.warn_days_opened,
        },
      });

      await tx.stockItemBrand.update({ data: { item_id: created.id }, where: { id: brand.id } });
      await tx.stockBrandBarcode.updateMany({
        data: { owner: item.owner, owner_id: item.owner_id },
        where: { brand_id: brand.id },
      });
      await tx.stockLot.updateMany({
        data: { item_id: created.id },
        where: { brand_id: brand.id },
      });
      await tx.stockMovement.updateMany({
        data: { item_id: created.id },
        where: { brand_id: brand.id },
      });
      await tx.stockPurchaseRow.updateMany({
        data: { item_id: created.id },
        where: { brand_id: brand.id },
      });
      await tx.stockPriceHistory.updateMany({
        data: { item_id: created.id },
        where: { brand_id: brand.id },
      });
      await syncRestockRows(tx, [item.id, created.id]);

      return created.id;
    });
  }

  async update(brandId: string, params: UpdateBrandParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const brand = await tx.stockItemBrand.findUniqueOrThrow({
        include: { item: { select: { id: true, owner: true, owner_id: true } } },
        where: { id: brandId },
      });

      if (hasMovedBarcode(params)) {
        for (const code of params.addBarcodes ?? []) {
          await assertBarcodeFree(tx, brand.item.owner, brand.item.owner_id, code, brandId);
        }
      }

      try {
        await tx.stockItemBrand.update({
          data: {
            archived_at: archivedAt(params.archived),
            description: params.description,
            estimated_unit_price_cents: params.estimatedUnitPriceCents,
            name: params.name,
            notes: params.notes,
          },
          where: { id: brandId },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException({
            code: 'BRAND_DUPLICATE',
            message: 'The item already has a brand with this name and description',
          });
        }

        throw error;
      }

      if ((params.removeBarcodes?.length ?? 0) > 0) {
        await tx.stockBrandBarcode.deleteMany({
          where: { brand_id: brandId, code: { in: params.removeBarcodes } },
        });
      }

      for (const code of params.addBarcodes ?? []) {
        await tx.stockBrandBarcode.upsert({
          create: {
            brand_id: brandId,
            code,
            owner: brand.item.owner,
            owner_id: brand.item.owner_id,
          },
          update: {},
          where: {
            owner_owner_id_code: { code, owner: brand.item.owner, owner_id: brand.item.owner_id },
          },
        });
      }
    });
  }

  // The brands of a source item move to the target; the default brand of the source becomes a named brand (its old
  // item name) and a name already taken by an active brand of the target gets a numeric suffix.
  private async moveBrands(
    tx: Tx,
    source: { description: string; id: string },
    targetId: string,
  ): Promise<void> {
    const taken = new Set(
      (
        await tx.stockItemBrand.findMany({
          select: { description: true, name: true },
          where: { archived_at: null, item_id: targetId },
        })
      ).map((brand) => `${brand.name.toLowerCase()}|${(brand.description ?? '').toLowerCase()}`),
    );
    const brands = await tx.stockItemBrand.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { item_id: source.id },
    });

    for (const brand of brands) {
      let name = brand.is_default ? source.description.slice(0, 60) : brand.name;
      let attempt = 1;

      while (
        !brand.archived_at &&
        taken.has(`${name.toLowerCase()}|${(brand.description ?? '').toLowerCase()}`)
      ) {
        attempt += 1;
        name = `${(brand.is_default ? source.description : brand.name).slice(0, 55)} (${attempt})`;
      }

      taken.add(`${name.toLowerCase()}|${(brand.description ?? '').toLowerCase()}`);
      await tx.stockItemBrand.update({
        data: { is_default: false, item_id: targetId, name },
        where: { id: brand.id },
      });
    }
  }

  // The rows of a source item on the shopping lists merge into the target's row of the same list (manual quantities
  // summed); the automatic rows are left to the restock sync.
  private async repointShoppingRows(tx: Tx, sourceId: string, targetId: string): Promise<void> {
    const rows = await tx.stockShoppingListRow.findMany({ where: { item_id: sourceId } });

    for (const row of rows) {
      const twin = await tx.stockShoppingListRow.findFirst({
        where: { item_id: targetId, list_id: row.list_id },
      });

      if (row.origin === 'AUTO' || row.origin === 'FORECAST') {
        await tx.stockShoppingListRow.delete({ where: { id: row.id } });
      } else if (twin) {
        await tx.stockShoppingListRow.update({
          data: {
            origin: twin.origin === 'MANUAL' ? 'MANUAL' : 'AUTO_EDITED',
            quantity: Number(twin.quantity) + Number(row.quantity),
          },
          where: { id: twin.id },
        });
        await tx.stockShoppingListRow.delete({ where: { id: row.id } });
      } else {
        await tx.stockShoppingListRow.update({
          data: { item_id: targetId },
          where: { id: row.id },
        });
      }
    }
  }
}
