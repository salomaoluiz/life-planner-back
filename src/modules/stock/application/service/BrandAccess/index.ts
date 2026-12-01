import { NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import {
  loadCatalogLookup,
  StockItemView,
  todayUtc,
  toStockItemView,
} from '@stock/application/service/StockView';
import { hasOwnerAccess, OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import StockEntity from '@stock/domain/entity/StockEntity';
import { IStockCatalogRepository, IStockRepository } from '@stock/domain/repository';

// 404 for a missing or unreadable item; 422 (042) for a write on an archived family.
export async function loadItemFor(
  repository: IStockRepository,
  owners: OwnerAccess[],
  id: string,
  write: boolean,
): Promise<StockEntity> {
  const item = await repository.findById(id);

  if (!item || !hasOwnerAccess(owners, item)) {
    throw new NotFoundException();
  }

  if (write) {
    ensureOwnerWritable(owners, item);
  }

  return item;
}

// The detail view of the item after a write (brands with barcodes, lots, forecast row).
export async function reloadView(
  repository: IStockRepository,
  catalogRepository: IStockCatalogRepository,
  id: string,
  today?: Date,
): Promise<StockItemView> {
  const item = await repository.findById(id, true);

  if (!item) {
    throw new NotFoundException();
  }

  return toStockItemView(
    item,
    today ?? todayUtc(),
    await loadCatalogLookup(catalogRepository, [item]),
  );
}
