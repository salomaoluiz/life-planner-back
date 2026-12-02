import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateStockMovementInput,
  CreateStockMovementSchema,
} from '@stock/application/dto/StockMovement';
import { assertBarcodeFree, normalizeOrThrow } from '@stock/application/service/BarcodeRules';
import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import {
  loadCatalogLookup,
  StockItemView,
  todayUtc,
  toStockItemView,
} from '@stock/application/service/StockView';
import { hasOwnerAccess } from '@stock/domain/entity/OwnerAccess';
import ShoppingListEntity from '@stock/domain/entity/ShoppingListEntity';
import StockEntity from '@stock/domain/entity/StockEntity';
import StockLotEntity from '@stock/domain/entity/StockLotEntity';
import StockMovementEntity, {
  StockMovementReasons,
  StockMovementTypes,
} from '@stock/domain/entity/StockMovementEntity';
import {
  IStockCatalogRepository,
  IStockRepository,
  MovementOperation,
  MovementOptions,
} from '@stock/domain/repository';
import { activeBrands, hasDuplicateBrand, preselectBrand } from '@stock/domain/service/BrandRules';
import { planConsumeWithChoice } from '@stock/domain/service/ExpiredLotChoice';
import {
  defaultOpenLot,
  findEntryLot,
  latestClosedLot,
  planConsume,
  planOpen,
} from '@stock/domain/service/LotAllocation';
import { averageLotPrice } from '@stock/domain/service/LotPrice';
import { fromMilli, quantityError, toMilli } from '@stock/domain/service/StockQuantity';

export interface CreateStockMovementOutput {
  item: StockItemView;
  movements: StockMovementEntity[];
}

type Movement = ReturnType<typeof CreateStockMovementSchema.parse>;

function assertPrecision(item: StockEntity, quantity: number): void {
  const error = quantityError(item.unit, quantity);

  if (error) {
    throw new UnprocessableEntityException(error);
  }
}
function legacyConsume(lots: StockLotEntity[], quantity: number, shelfLifeDays?: number) {
  const steps = planConsume(lots, quantity, shelfLifeDays);

  return steps && { consumes: steps, discards: [] };
}
function lotOf(item: StockEntity, lotId: string): StockLotEntity {
  const lot = item.lots.find((candidate) => candidate.id === lotId);

  if (!lot) {
    throw new NotFoundException('Lot not found');
  }

  return lot;
}
function minus(total: number, taken: number) {
  return fromMilli(toMilli(total) - toMilli(taken));
}

// Spec 116 FR 8-17. Runs inside the item lock with every lot, so the plan always starts from committed data.
export class CreateStockMovementUseCase implements UseCaseWithParams<
  CreateStockMovementInput,
  CreateStockMovementOutput
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
  ) {}

  async execute(params: CreateStockMovementInput): Promise<CreateStockMovementOutput> {
    const input = validate(CreateStockMovementSchema, params);
    const found = await this.stockRepository.findById(input.itemId);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found)) {
      throw new NotFoundException();
    }

    ensureOwnerWritable(input.accessibleOwners, found);

    if (input.expiredLots !== undefined && input.type !== 'CONSUME') {
      throw new UnprocessableEntityException('expiredLots only applies to CONSUME');
    }

    const today = input.today ?? todayUtc();
    const newBrand = await resolveNewBrand(this.stockRepository, input, found);
    const catalog = await loadCatalogLookup(this.catalogRepository, [found]);
    // Throwing inside the planner aborts the transaction: a refused movement writes nothing.
    const result = await this.stockRepository.applyMovement(
      input.itemId,
      input.userId,
      (item, createdBrandId) =>
        plan(input, item, today, defaultCurrency(catalog.shoppingLists, found), createdBrandId),
      { clientId: input.clientId, gestureId: input.gestureId, newBrand },
    );

    if (!result) {
      throw new NotFoundException();
    }

    return {
      item: toStockItemView(result.item, today, catalog),
      movements: result.movements,
    };
  }
}

// Spec 133 FR 13: `newBrand` of an ENTRY: the code is normalized and checked in the owner, the name must be free.
async function resolveNewBrand(
  repository: IStockRepository,
  input: Movement,
  item: StockEntity,
): Promise<MovementOptions['newBrand']> {
  if (input.type !== 'ENTRY' || !input.newBrand) {
    return undefined;
  }

  if (input.brandId) {
    throw new UnprocessableEntityException('Send brandId or newBrand, not both');
  }

  if (hasDuplicateBrand(item.brands, input.newBrand)) {
    throw new UnprocessableEntityException({
      code: 'BRAND_DUPLICATE',
      message: 'The item already has a brand with this name and description',
    });
  }

  const barcode =
    input.newBrand.barcode === undefined ? undefined : normalizeOrThrow(input.newBrand.barcode);

  if (barcode) {
    await assertBarcodeFree(repository, item, barcode);
  }

  return { ...input.newBrand, barcode };
}

// FR 26: the currency of an ENTRY price: the owner's default list, else BRL.
function defaultCurrency(lists: ShoppingListEntity[], item: StockEntity): string {
  return (
    lists.find(
      (list) => list.isDefault && list.owner === item.owner && list.ownerId === item.ownerId,
    )?.currency ?? 'BRL'
  );
}
// Spec 133 FR 13 + section 10: an ENTRY names its brand; with one active brand it is implied. Offline entries queued
// by a client that predates the brands (they carry an Idempotency-Key and no brand) fall back to the brand of the
// latest lot until LEGACY_BRANDLESS_ENTRY_UNTIL, instead of failing.
export const LEGACY_BRANDLESS_ENTRY_UNTIL = new Date('2027-01-31T00:00:00.000Z');
function entryBrandId(
  movement: Extract<Movement, { type: 'ENTRY' }>,
  item: StockEntity,
  today: Date,
  createdBrandId?: string,
): string {
  if (createdBrandId) {
    return createdBrandId;
  }

  const active = activeBrands(item.brands);

  if (movement.brandId) {
    if (!active.some((brand) => brand.id === movement.brandId)) {
      throw new UnprocessableEntityException({
        code: 'BRAND_NOT_FOUND',
        message: 'The brand does not belong to the item or is archived',
      });
    }

    return movement.brandId;
  }

  if (active.length === 1) {
    return active[0].id;
  }

  const latest = [...item.lots].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

  if (
    movement.clientId &&
    today < LEGACY_BRANDLESS_ENTRY_UNTIL &&
    latest &&
    active.some((brand) => brand.id === latest.brandId)
  ) {
    return latest.brandId;
  }

  throw new UnprocessableEntityException({
    code: 'BRAND_REQUIRED',
    message: 'Choose the brand of the entry',
  });
}
function plan(
  movement: Movement,
  item: StockEntity,
  today: Date,
  fallbackCurrency: string,
  createdBrandId?: string,
): MovementOperation[] {
  const note = movement.note;

  switch (movement.type) {
    case 'ADJUST': {
      assertPrecision(item, movement.countedQuantity);

      // Default lot: the one with the most quantity (ties by id).
      const lot = movement.lotId
        ? lotOf(item, movement.lotId)
        : [...item.lots]
            .filter((candidate) => candidate.quantity > 0)
            .sort((a, b) => b.quantity - a.quantity || a.id.localeCompare(b.id))[0];
      const delta = fromMilli(toMilli(movement.countedQuantity) - toMilli(lot?.quantity ?? 0));

      if (delta === 0) {
        return [];
      }

      const adjust = { note, quantity: delta, type: StockMovementTypes.ADJUST };

      return [
        lot
          ? {
              lot: { id: lot.id },
              movement: adjust,
              update: { quantity: movement.countedQuantity },
            }
          : {
              lot: {
                create: {
                  brandId: (preselectBrand(item.brands) as { id: string }).id,
                  quantity: movement.countedQuantity,
                },
              },
              movement: adjust,
            },
      ];
    }
    case 'CONSUME': {
      assertPrecision(item, movement.quantity);

      const lots = movement.lotId ? [lotOf(item, movement.lotId)] : item.lots;
      // Spec 117 FR 25: an explicit choice decides which lots are touched; without one the 116 rule stands (open
      // lots first, then by expiration, expired lots included), so 116 clients behave as before.
      const steps = movement.expiredLots
        ? planConsumeWithChoice(lots, movement.quantity, movement.expiredLots, item, today)
        : legacyConsume(lots, movement.quantity, item.openedShelfLifeDays);

      if (!steps) {
        throw new ConflictException('Not enough quantity');
      }

      return [
        ...steps.discards.map((step) => ({
          lot: { id: step.lotId },
          movement: {
            note,
            quantity: -step.quantity,
            reason: StockMovementReasons.EXPIRED,
            type: StockMovementTypes.DISCARD,
          },
          update: { quantity: minus(lotOf(item, step.lotId).quantity, step.quantity) },
        })),
        ...steps.consumes.map((step) => ({
          lot: { id: step.lotId },
          movement: { note, quantity: -step.quantity, type: StockMovementTypes.CONSUME },
          update: { quantity: minus(lotOf(item, step.lotId).quantity, step.quantity) },
        })),
      ];
    }
    case 'DISCARD': {
      const lot = lotOf(item, movement.lotId);
      const quantity = movement.quantity ?? lot.quantity;

      assertPrecision(item, quantity);

      if (lot.quantity <= 0 || toMilli(quantity) > toMilli(lot.quantity)) {
        throw new ConflictException('Not enough quantity');
      }

      return [
        {
          lot: { id: lot.id },
          movement: {
            note,
            quantity: -quantity,
            reason: movement.reason,
            type: StockMovementTypes.DISCARD,
          },
          update: { quantity: minus(lot.quantity, quantity) },
        },
      ];
    }
    case 'ENTRY': {
      assertPrecision(item, movement.quantity);

      const brandId = entryBrandId(movement, item, today, createdBrandId);
      const lot =
        movement.expirationDate === undefined && movement.target === 'LATEST_CLOSED'
          ? latestClosedLot(item.lots.filter((candidate) => candidate.brandId === brandId))
          : findEntryLot(item.lots, movement.expirationDate, brandId);
      const currency =
        movement.unitPriceCents === undefined ? undefined : (movement.currency ?? fallbackCurrency);
      const entry = {
        currency,
        note,
        quantity: movement.quantity,
        reason: movement.reason,
        type: StockMovementTypes.ENTRY,
        unitPriceCents: movement.unitPriceCents,
      };

      if (!lot) {
        return [
          {
            lot: {
              create: {
                brandId,
                currency,
                expirationDate: movement.expirationDate,
                purchaseDate: movement.purchaseDate ?? today,
                quantity: movement.quantity,
                unitPriceCents: movement.unitPriceCents,
              },
            },
            movement: entry,
          },
        ];
      }

      // FR 26: an entry into an existing lot averages the lot price by quantity.
      const price = averageLotPrice(
        { quantity: lot.quantity, unitPriceCents: lot.unitPriceCents },
        { quantity: movement.quantity, unitPriceCents: movement.unitPriceCents },
      );

      return [
        {
          lot: { id: lot.id },
          movement: entry,
          update: {
            ...(price === lot.unitPriceCents
              ? {}
              : { currency: currency ?? lot.currency, unitPriceCents: price }),
            quantity: fromMilli(toMilli(lot.quantity) + toMilli(movement.quantity)),
          },
        },
      ];
    }
    case 'OPEN': {
      assertPrecision(item, movement.quantity);

      const lot = movement.lotId ? lotOf(item, movement.lotId) : defaultOpenLot(item.lots);

      if (!lot || lot.quantity <= 0) {
        throw new UnprocessableEntityException('There is no closed lot to open');
      }

      if (lot.openedAt) {
        throw new ConflictException('Lot is already open');
      }

      const { openedQuantity, split } = planOpen(lot, movement.quantity);
      const opened = { note, quantity: openedQuantity, type: StockMovementTypes.OPEN };

      return split
        ? [
            { lot: { id: lot.id }, update: { quantity: minus(lot.quantity, openedQuantity) } },
            {
              lot: {
                create: {
                  brandId: lot.brandId,
                  currency: lot.currency,
                  expirationDate: lot.expirationDate,
                  openedAt: today,
                  purchaseDate: lot.purchaseDate,
                  quantity: openedQuantity,
                  unitPriceCents: lot.unitPriceCents,
                },
              },
              movement: opened,
            },
          ]
        : [{ lot: { id: lot.id }, movement: opened, update: { openedAt: today } }];
    }
  }
}
