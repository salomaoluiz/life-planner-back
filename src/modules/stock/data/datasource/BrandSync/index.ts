import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType, Prisma, StockItemBrand } from '@db/client';
import {
  NewBrandDatasourceParams,
  StockBrandRow,
} from '@stock/data/repository/datasource/IStockDatasource';

type Client = Pick<Prisma.TransactionClient, 'stockBrandBarcode' | 'stockItem' | 'stockItemBrand'>;

// The brand that holds a code of the owner (spec 133 FR 20): the item and the brand go in the 409.
export async function assertBarcodeFree(
  client: Pick<Prisma.TransactionClient, 'stockBrandBarcode'>,
  owner: OwnerType,
  ownerId: string,
  code: string,
  exceptBrandId?: string,
): Promise<void> {
  const holder = await findBarcodeHolder(client, owner, ownerId, code);

  if (holder && holder.brand_id !== exceptBrandId) {
    throw new ConflictException({
      brandId: holder.brand.id,
      brandName: holder.brand.name,
      code: 'BARCODE_IN_USE',
      description: holder.brand.item.description,
      itemId: holder.brand.item.id,
      message: 'Barcode already in use',
    });
  }
}
export async function findBarcodeHolder(
  client: Pick<Prisma.TransactionClient, 'stockBrandBarcode'>,
  owner: OwnerType,
  ownerId: string,
  code: string,
) {
  return client.stockBrandBarcode.findFirst({
    include: { brand: { include: { item: { select: { description: true, id: true } } } } },
    where: { code, owner, owner_id: ownerId },
  });
}
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

// Creates a brand (and its first barcode) of an item; the code is checked in the owner first (409 with item + brand).
export async function insertBrand(
  client: Client,
  item: { id: string; owner: OwnerType; owner_id: string },
  params: NewBrandDatasourceParams,
): Promise<StockItemBrand> {
  if (params.barcode) {
    await assertBarcodeFree(client, item.owner, item.owner_id, params.barcode);
  }

  try {
    return await client.stockItemBrand.create({
      data: {
        barcodes: params.barcode
          ? { create: { code: params.barcode, owner: item.owner, owner_id: item.owner_id } }
          : undefined,
        description: params.description,
        estimated_unit_price_cents: params.estimated_unit_price_cents,
        is_default: params.is_default ?? false,
        item_id: item.id,
        name: params.name,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new UnprocessableEntityException({
        code: 'BRAND_DUPLICATE',
        message: 'The item already has a brand with this name and description',
      });
    }

    throw error;
  }
}

// Spec 133 NFR: the list loads only id/name/description/isDefault-level columns (no barcodes); the detail and the
// writes load everything, still in ONE extra statement whatever the item count.
export async function withBrands<T extends { id: string }>(
  client: Pick<Prisma.TransactionClient, 'stockItemBrand'>,
  items: T[],
  full: boolean,
): Promise<({ brands: StockBrandRow[] } & T)[]> {
  if (items.length === 0) {
    return [];
  }

  const rows = await client.stockItemBrand.findMany({
    include: full ? { barcodes: { orderBy: { code: 'asc' } } } : undefined,
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    where: { item_id: { in: items.map((item) => item.id) } },
  });

  return items.map((item) => ({
    ...item,
    brands: rows.filter((brand) => brand.item_id === item.id),
  }));
}

// Spec 133 FR 17: the manual price typed on an item row lands on the brand bought last (else the oldest active one).
export async function setItemEstimate(
  tx: Pick<Prisma.TransactionClient, 'stockItemBrand' | 'stockMovement'>,
  itemId: string,
  cents: null | number,
): Promise<void> {
  const last = await tx.stockMovement.findFirst({
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    select: { brand_id: true },
    where: { brand: { archived_at: null }, item_id: itemId, type: 'ENTRY' },
  });
  const brand = last?.brand_id
    ? { id: last.brand_id }
    : await tx.stockItemBrand.findFirst({
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        select: { id: true },
        where: { archived_at: null, item_id: itemId },
      });

  if (brand) {
    await tx.stockItemBrand.update({
      data: { estimated_unit_price_cents: cents },
      where: { id: brand.id },
    });
  }
}
