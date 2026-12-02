import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpsertPurchaseRowInput,
  UpsertPurchaseRowParsed,
  UpsertPurchaseRowSchema,
} from '@stock/application/dto/Purchase';
import { normalizeOrThrow } from '@stock/application/service/BarcodeRules';
import {
  ensureRowsWritable,
  loadWritablePurchase,
} from '@stock/application/service/PurchaseAccess';
import { PurchaseRowView, toPurchaseRowView } from '@stock/application/service/PurchaseView';
import { hasOwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import {
  IPurchaseRepository,
  IShoppingListRepository,
  IStockRepository,
  PurchaseRowRecord,
  UpsertPurchaseRowResult,
} from '@stock/domain/repository';
import { resolvePrice } from '@stock/domain/service/PurchaseMath';
import { quantityError } from '@stock/domain/service/StockQuantity';

export interface UpsertPurchaseRowOutput {
  conflict?: UpsertPurchaseRowResult['conflict'];
  convertedToOutside: boolean;
  row: PurchaseRowView;
}

// FR 14: the typed price wins; a quantity change keeps the typed one and recomputes the other.
function pricesOf(input: UpsertPurchaseRowParsed, existing?: PurchaseRowRecord) {
  const quantity =
    input.quantity === undefined ? existing?.quantity : (input.quantity ?? undefined);

  if (input.unitPriceCents === null || input.lineTotalCents === null) {
    return { lineTotalCents: null, priceInput: undefined, quantity, unitPriceCents: null };
  }

  if (input.unitPriceCents !== undefined) {
    return {
      ...resolvePrice({ priceInput: 'UNIT', quantity, unitPriceCents: input.unitPriceCents }),
      quantity,
    };
  }

  if (input.lineTotalCents !== undefined) {
    return { ...resolvePrice({ lineTotalCents: input.lineTotalCents, quantity }), quantity };
  }

  if (existing && input.quantity !== undefined && existing.priceInput) {
    return {
      ...resolvePrice({
        lineTotalCents: existing.lineTotalCents,
        priceInput: existing.priceInput,
        quantity,
        unitPriceCents: existing.unitPriceCents,
      }),
      quantity,
    };
  }

  return { quantity };
}

// Spec 120 FR 12-18: one idempotent write of a purchase row (tick, price, expiration, "Não tinha").
export class UpsertPurchaseRowUseCase implements UseCaseWithParams<
  UpsertPurchaseRowInput,
  UpsertPurchaseRowOutput
> {
  constructor(
    @Inject('IShoppingListRepository')
    private readonly listRepository: IShoppingListRepository,
    @Inject('IPurchaseRepository')
    private readonly purchaseRepository: IPurchaseRepository,
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
  ) {}

  async execute(params: UpsertPurchaseRowInput): Promise<UpsertPurchaseRowOutput> {
    const input = validate(UpsertPurchaseRowSchema, params);
    const purchase = await loadWritablePurchase(
      this.purchaseRepository,
      input.accessibleOwners,
      input.purchaseId,
    );

    ensureRowsWritable(purchase, input.userId, new Date());

    const existing = (await this.purchaseRepository.findRows([purchase.id])).find(
      (row) => row.id === input.rowId,
    );
    let rowItem: Awaited<ReturnType<IStockRepository['findById']>>;

    if (input.itemId) {
      rowItem = await this.stockRepository.findById(input.itemId);

      if (!rowItem || !hasOwnerAccess(input.accessibleOwners, rowItem)) {
        throw new NotFoundException();
      }

      if (rowItem.owner !== purchase.owner || rowItem.ownerId !== purchase.ownerId) {
        throw new UnprocessableEntityException('The item belongs to another owner');
      }
    }

    let listRecord: Awaited<ReturnType<IShoppingListRepository['findRowById']>>;

    if (input.listRowId) {
      listRecord = await this.listRepository.findRowById(input.listRowId);

      if (!listRecord || listRecord.list.id !== purchase.listId) {
        throw new NotFoundException();
      }
    }

    // Spec 133 FR 18: the brand must be an active brand of the row's item.
    const rowItemId = input.itemId ?? existing?.itemId ?? listRecord?.item?.id;

    if (rowItemId && !rowItem) {
      rowItem = await this.stockRepository.findById(rowItemId);
    }

    if (input.brandId && rowItemId) {
      if (!rowItem?.brands.some((brand) => brand.id === input.brandId && !brand.archivedAt)) {
        throw new UnprocessableEntityException({
          code: 'BRAND_NOT_FOUND',
          message: 'The brand does not belong to the item or is archived',
        });
      }
    }

    // Spec 137 FR 8: an item row may take another unit only while the item is empty.
    if (
      rowItem &&
      input.unit &&
      input.unit !== rowItem.unit &&
      rowItem.lots.some((lot) => lot.quantity > 0)
    ) {
      throw new UnprocessableEntityException({
        code: 'UNIT_LOCKED',
        message: 'Change the unit only when the item is empty',
      });
    }

    const unit: StockUnits | undefined =
      input.unit ?? existing?.unit ?? rowItem?.unit ?? listRecord?.row.unit;

    const prices = pricesOf(input, existing);
    const error = unit && prices.quantity ? quantityError(unit, prices.quantity) : undefined;

    if (error) {
      throw new UnprocessableEntityException(error);
    }

    const result = await this.purchaseRepository.upsertRow({
      barcode: input.barcode === undefined ? undefined : normalizeOrThrow(input.barcode),
      brandId: input.brandId,
      clientId: input.clientId,
      description: input.description,
      expirationDate: input.expirationDate,
      itemId: input.itemId,
      lineTotalCents: prices.lineTotalCents,
      listRowId: input.listRowId,
      priceInput: prices.priceInput,
      purchaseId: purchase.id,
      quantity: input.quantity === undefined ? undefined : prices.quantity,
      rowId: input.rowId,
      state: input.state,
      unit: input.unit,
      unitPriceCents: prices.unitPriceCents,
      userId: input.userId,
    });

    return {
      conflict: result.conflict,
      convertedToOutside: result.convertedToOutside,
      row: toPurchaseRowView(result.row, new Map()),
    };
  }
}
