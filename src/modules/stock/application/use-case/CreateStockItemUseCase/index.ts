import { ForbiddenException, Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateStockItemInput,
  CreateStockItemSchema,
} from '@stock/application/dto/CreateStockItem';
import { assertBarcodeFree, normalizeOrThrow } from '@stock/application/service/BarcodeRules';
import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import { assertItemShoppingList } from '@stock/application/service/ShoppingListAccess';
import { assertStockLimits, loadCatalogRefs } from '@stock/application/service/StockRules';
import {
  loadCatalogLookup,
  StockItemView,
  todayUtc,
  toStockItemView,
} from '@stock/application/service/StockView';
import { RefreshStockEmbeddingUseCase } from '@stock/application/use-case/RefreshStockEmbeddingUseCase';
import { hasOwnerAccess } from '@stock/domain/entity/OwnerAccess';
import {
  IShoppingListRepository,
  IStockCatalogRepository,
  IStockRepository,
} from '@stock/domain/repository';
import { DEFAULT_BRAND_NAME } from '@stock/domain/service/BrandRules';
import { quantityError } from '@stock/domain/service/StockQuantity';

export class CreateStockItemUseCase implements UseCaseWithParams<
  CreateStockItemInput,
  StockItemView
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
    private readonly refreshEmbedding: RefreshStockEmbeddingUseCase,
    @Inject('IShoppingListRepository')
    private readonly listRepository: IShoppingListRepository,
  ) {}

  async execute(params: CreateStockItemInput): Promise<StockItemView> {
    const input = validate(CreateStockItemSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    const precision =
      quantityError(input.unit, input.quantity) ??
      (input.quickStep === undefined ? undefined : quantityError(input.unit, input.quickStep));

    if (precision) {
      throw new UnprocessableEntityException(precision);
    }

    assertStockLimits(input);

    const barcode =
      input.brand?.barcode === undefined ? undefined : normalizeOrThrow(input.brand.barcode);

    if (barcode) {
      await assertBarcodeFree(this.stockRepository, target, barcode);
    }

    await loadCatalogRefs(this.catalogRepository, target, input);

    if (input.shoppingListId) {
      await assertItemShoppingList(
        this.listRepository,
        target,
        input.shoppingListId,
        input.stockOnly,
      );
    }

    const today = input.today ?? todayUtc();
    const item = await this.stockRepository.create({
      brand: {
        barcode,
        description: input.brand?.description,
        estimatedUnitPriceCents: input.brand?.estimatedUnitPriceCents,
        isDefault: !input.brand?.name,
        name: input.brand?.name ?? DEFAULT_BRAND_NAME,
      },
      categoryId: input.categoryId,
      description: input.description,
      firstLot:
        input.quantity > 0
          ? {
              expirationDate: input.expirationDate,
              purchaseDate: input.purchaseDate ?? today,
              quantity: input.quantity,
            }
          : undefined,
      idealQuantity: input.idealQuantity,
      locationId: input.locationId,
      minQuantity: input.minQuantity,
      notes: input.notes,
      openedShelfLifeDays: input.openedShelfLifeDays,
      owner: input.owner,
      ownerId: input.ownerId,
      quickStep: input.quickStep,
      shoppingListId: input.shoppingListId,
      stockOnly: input.stockOnly,
      unit: input.unit,
      userId: input.userId,
      warnDaysClosed: input.warnDaysClosed,
      warnDaysOpened: input.warnDaysOpened,
    });

    // After the write and never awaited: the provider must not slow the request (FR 31).
    void this.refreshEmbedding.execute({ id: item.id }).catch(() => undefined);

    return toStockItemView(item, today, await loadCatalogLookup(this.catalogRepository, [target]));
  }
}
