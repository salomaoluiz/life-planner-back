import { Injectable } from '@nestjs/common';

import {
  CreateStockCategoryApiInput,
  CreateStockItemApiInput,
  CreateStockLocationApiInput,
  CreateStockMovementApiInput,
  StockCategoryNodeOutput,
  StockItemApiOutput,
  StockItemDetailApiOutput,
  StockListItemApiOutput,
  StockLocationNodeOutput,
  UpdateStockCategoryApiInput,
  UpdateStockItemApiInput,
  UpdateStockLocationApiInput,
  WasteApiOutput,
} from '@api/stock/v1/dto/stock.dto';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoriesUseCase } from '@finance/application/use-case/GetCategoriesUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { AccountStatus, TransactionType } from '@finance/domain/enum';
import { GetRoutineStockLabelsUseCase } from '@routine/application/use-case/GetRoutineStockLabelsUseCase';
import { GetTasksStockDemandsUseCase } from '@routine/application/use-case/GetTasksStockDemandsUseCase';
import { RemoveStockLinksUseCase } from '@routine/application/use-case/RemoveStockLinksUseCase';
import { RoutineMarkLabel } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { StockItemView } from '@stock/application/service/StockView';
import { CreateStockCategorySuggestionsUseCase } from '@stock/application/use-case/CreateStockCategorySuggestionsUseCase';
import { CreateStockCategoryUseCase } from '@stock/application/use-case/CreateStockCategoryUseCase';
import { CreateStockItemUseCase } from '@stock/application/use-case/CreateStockItemUseCase';
import { CreateStockLocationSuggestionsUseCase } from '@stock/application/use-case/CreateStockLocationSuggestionsUseCase';
import { CreateStockLocationUseCase } from '@stock/application/use-case/CreateStockLocationUseCase';
import { CreateStockMovementUseCase } from '@stock/application/use-case/CreateStockMovementUseCase';
import { DeleteStockCategoryUseCase } from '@stock/application/use-case/DeleteStockCategoryUseCase';
import { DeleteStockItemUseCase } from '@stock/application/use-case/DeleteStockItemUseCase';
import { DeleteStockLocationUseCase } from '@stock/application/use-case/DeleteStockLocationUseCase';
import { DismissLeftoverUseCase } from '@stock/application/use-case/DismissLeftoverUseCase';
import { GetConsumptionWeeksUseCase } from '@stock/application/use-case/GetConsumptionWeeksUseCase';
import { GetFrequentStockItemsUseCase } from '@stock/application/use-case/GetFrequentStockItemsUseCase';
import { GetItemsStockSnapshotUseCase } from '@stock/application/use-case/GetItemsStockSnapshotUseCase';
import { GetOwnerChangePreviewUseCase } from '@stock/application/use-case/GetOwnerChangePreviewUseCase';
import { GetStockCategoriesUseCase } from '@stock/application/use-case/GetStockCategoriesUseCase';
import { GetStockItemByIdUseCase } from '@stock/application/use-case/GetStockItemByIdUseCase';
import { GetStockItemsUseCase } from '@stock/application/use-case/GetStockItemsUseCase';
import { GetStockLocationByIdUseCase } from '@stock/application/use-case/GetStockLocationByIdUseCase';
import { GetStockLocationsUseCase } from '@stock/application/use-case/GetStockLocationsUseCase';
import { GetStockMovementsUseCase } from '@stock/application/use-case/GetStockMovementsUseCase';
import { GetWasteUseCase } from '@stock/application/use-case/GetWasteUseCase';
import { SetGestureExpirationUseCase } from '@stock/application/use-case/SetGestureExpirationUseCase';
import { SetScheduledDemandsUseCase } from '@stock/application/use-case/SetScheduledDemandsUseCase';
import { SuggestStockItemsUseCase } from '@stock/application/use-case/SuggestStockItemsUseCase';
import { UndoStockGestureUseCase } from '@stock/application/use-case/UndoStockGestureUseCase';
import { UpdateStockCategoryUseCase } from '@stock/application/use-case/UpdateStockCategoryUseCase';
import { UpdateStockItemUseCase } from '@stock/application/use-case/UpdateStockItemUseCase';
import { UpdateStockLocationUseCase } from '@stock/application/use-case/UpdateStockLocationUseCase';
import BrandEntity from '@stock/domain/entity/BrandEntity';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import StockCategoryEntity from '@stock/domain/entity/StockCategoryEntity';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import StockLocationEntity from '@stock/domain/entity/StockLocationEntity';
import StockMovementEntity, {
  StockMovementReasons,
} from '@stock/domain/entity/StockMovementEntity';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

export function toListItemOutput(view: StockItemView): StockListItemApiOutput {
  const { item } = view;

  return {
    // Spec 133 NFR: an item with only its default brand sends no brand rows and no next lot in the list (payload size).
    brands: hasBrandParts(item.brands) ? item.brands.map(toBrandRefOutput) : [],
    category: view.category ?? null,
    categoryId: item.categoryId ?? null,
    createdAt: item.createdAt.toISOString(),
    description: item.description,
    ...(view.effectiveShoppingListId === undefined
      ? {}
      : { effectiveShoppingListId: view.effectiveShoppingListId }),
    expirationStatus: view.expirationStatus,
    hasExpiredLot: view.hasExpiredLot,
    ...(view.hasForecastRow ? { hasForecastRow: true } : {}),
    ...(view.hasForecastRow ? forecastOutput(view) : {}),
    hasOpenLot: view.hasOpenLot,
    id: item.id,
    idealQuantity: item.idealQuantity ?? null,
    ...(view.leftover
      ? {
          leftover: {
            date: day(view.leftover.date),
            lotId: view.leftover.lotId,
            quantity: view.leftover.quantity,
          },
        }
      : {}),
    location: view.location ? { ...view.location, parentId: view.location.parentId ?? null } : null,
    locationId: item.locationId ?? null,
    minQuantity: item.minQuantity ?? null,
    nearestExpiration: dayOrNull(view.nearestExpiration),
    needsRestock: view.needsRestock,
    // The "use first" line only matters when there is a choice between brands.
    nextLot:
      item.brands.filter((brand) => !brand.archivedAt).length > 1
        ? toNextLotOutput(view.nextLot)
        : null,
    notes: item.notes ?? null,
    openedShelfLifeDays: item.openedShelfLifeDays ?? null,
    owner: item.owner,
    ownerId: item.ownerId,
    quantity: view.quantity,
    quickStep: item.quickStep ?? null,
    restockQuantity: view.restockQuantity,
    ...(item.shoppingListId === undefined ? {} : { shoppingListId: item.shoppingListId }),
    stockOnly: item.stockOnly,
    unit: item.unit,
    updatedAt: item.updatedAt.toISOString(),
    warnDaysClosed: item.warnDaysClosed,
    warnDaysOpened: item.warnDaysOpened,
  };
}

// Absent (not false/null) when default, to keep the 1000-item list lean.
function hasBrandParts(brands: BrandEntity[]) {
  return !(brands.length === 1 && brands[0].isDefault && brands[0].barcodes.length === 0);
}
function toBrandOutput(brand: BrandEntity) {
  return {
    archived: brand.archivedAt !== undefined,
    barcodes: brand.barcodes,
    description: brand.description ?? null,
    estimatedUnitPriceCents: brand.estimatedUnitPriceCents ?? null,
    id: brand.id,
    isDefault: brand.isDefault,
    name: brand.name,
    notes: brand.notes ?? null,
    quantity: brand.quantity ?? 0,
  };
}
function toBrandRefOutput(brand: BrandEntity) {
  return {
    ...(brand.archivedAt === undefined ? {} : { archived: true }),
    ...(brand.description === undefined ? {} : { description: brand.description }),
    id: brand.id,
    ...(brand.isDefault ? { isDefault: true } : {}),
    name: brand.name,
  };
}
function toNextLotOutput(next: StockItemView['nextLot']) {
  return next
    ? {
        brandId: next.brandId,
        expirationDate: dayOrNull(next.expirationDate),
        lotId: next.lotId,
        openedAt: dayOrNull(next.openedAt),
      }
    : null;
}
// The list carries the forecast of an item only when it has a forecast row; the detail always (`toItemOutput`).
export function toItemOutput(view: StockItemView): StockItemApiOutput {
  return {
    ...toListItemOutput(view),
    brands: view.item.brands.map(toBrandOutput),
    nextLot: toNextLotOutput(view.nextLot),
    ...forecastOutput(view),
    ...(view.hasForecastRow ? {} : { hasForecastRow: false }),
    forecastRow: view.forecastRow
      ? {
          listId: view.forecastRow.listId,
          listName: view.forecastRow.listName ?? null,
          quantity: view.forecastRow.quantity,
        }
      : null,
    lots: view.lots.map(
      ({ effectiveExpiration, expirationStatus, leftoverDismissed, leftoverQuantity, lot }) => ({
        brandId: lot.brandId,
        currency: lot.currency ?? null,
        effectiveExpiration: dayOrNull(effectiveExpiration),
        expirationDate: dayOrNull(lot.expirationDate),
        expirationStatus,
        id: lot.id,
        leftoverDismissed,
        leftoverQuantity: leftoverQuantity ?? null,
        openedAt: dayOrNull(lot.openedAt),
        purchaseDate: dayOrNull(lot.purchaseDate),
        quantity: lot.quantity,
        unitPriceCents: lot.unitPriceCents ?? null,
      }),
    ),
    waste90d: view.waste90d
      ? { ...view.waste90d, mainReason: view.waste90d.mainReason as StockMovementReasons }
      : null,
  };
}

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}
function dayOrNull(date?: Date) {
  return date ? day(date) : null;
}
function forecastOutput(view: StockItemView) {
  return view.forecast
    ? {
        forecast: {
          computedOn: dayOrNull(view.forecast.computedOn),
          dailyRate: view.forecast.dailyRate,
          emptyDate: dayOrNull(view.forecast.emptyDate),
          minDate: dayOrNull(view.forecast.minDate),
          status: view.forecast.status,
          weeklyRate: view.forecast.weeklyRate,
        },
      }
    : {};
}
function toCategoryOutput(category: StockCategoryEntity) {
  return {
    color: category.color,
    financeCategoryId: category.financeCategoryId ?? null,
    icon: category.icon,
    id: category.id,
    name: category.name,
    owner: category.owner,
    ownerId: category.ownerId,
    parentId: category.parentId ?? null,
    status: category.status,
  };
}
function toLocationOutput(location: StockLocationEntity, itemCount?: number, path?: string) {
  return {
    color: location.color,
    icon: location.icon,
    id: location.id,
    ...(itemCount === undefined ? {} : { itemCount }),
    name: location.name,
    owner: location.owner,
    ownerId: location.ownerId,
    parentId: location.parentId ?? null,
    ...(path === undefined ? {} : { path }),
    status: location.status,
  };
}

@Injectable()
export class StockService {
  constructor(
    private readonly createStockCategorySuggestionsUseCase: CreateStockCategorySuggestionsUseCase,
    private readonly createStockCategoryUseCase: CreateStockCategoryUseCase,
    private readonly createStockItemUseCase: CreateStockItemUseCase,
    private readonly createStockLocationSuggestionsUseCase: CreateStockLocationSuggestionsUseCase,
    private readonly createStockLocationUseCase: CreateStockLocationUseCase,
    private readonly createStockMovementUseCase: CreateStockMovementUseCase,
    private readonly deleteStockCategoryUseCase: DeleteStockCategoryUseCase,
    private readonly deleteStockItemUseCase: DeleteStockItemUseCase,
    private readonly deleteStockLocationUseCase: DeleteStockLocationUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly db: Database,
    private readonly dismissLeftoverUseCase: DismissLeftoverUseCase,
    private readonly getCategoriesUseCase: GetCategoriesUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
    private readonly getConsumptionWeeksUseCase: GetConsumptionWeeksUseCase,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly getFrequentStockItemsUseCase: GetFrequentStockItemsUseCase,
    private readonly getItemsStockSnapshotUseCase: GetItemsStockSnapshotUseCase,
    private readonly getOwnerChangePreviewUseCase: GetOwnerChangePreviewUseCase,
    private readonly getRoutineStockLabelsUseCase: GetRoutineStockLabelsUseCase,
    private readonly getStockCategoriesUseCase: GetStockCategoriesUseCase,
    private readonly getStockItemByIdUseCase: GetStockItemByIdUseCase,
    private readonly getStockItemsUseCase: GetStockItemsUseCase,
    private readonly getStockLocationByIdUseCase: GetStockLocationByIdUseCase,
    private readonly getStockLocationsUseCase: GetStockLocationsUseCase,
    private readonly getStockMovementsUseCase: GetStockMovementsUseCase,
    private readonly getTasksStockDemandsUseCase: GetTasksStockDemandsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getWasteUseCase: GetWasteUseCase,
    private readonly removeStockLinksUseCase: RemoveStockLinksUseCase,
    private readonly setGestureExpirationUseCase: SetGestureExpirationUseCase,
    private readonly setScheduledDemandsUseCase: SetScheduledDemandsUseCase,
    private readonly suggestStockItemsUseCase: SuggestStockItemsUseCase,
    private readonly undoStockGestureUseCase: UndoStockGestureUseCase,
    private readonly updateStockCategoryUseCase: UpdateStockCategoryUseCase,
    private readonly updateStockItemUseCase: UpdateStockItemUseCase,
    private readonly updateStockLocationUseCase: UpdateStockLocationUseCase,
  ) {}

  async create(userId: string, input: CreateStockItemApiInput): Promise<StockItemApiOutput> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return toItemOutput(
      await this.createStockItemUseCase.execute({ ...input, accessibleOwners, userId }),
    );
  }

  async createCategory(userId: string, input: CreateStockCategoryApiInput) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const financeCategories = input.financeCategoryId
      ? await this.getFinanceCategories(accessibleOwners, input.ownerId)
      : undefined;

    return toCategoryOutput(
      await this.createStockCategoryUseCase.execute({
        ...input,
        accessibleOwners,
        financeCategories,
        iconCatalog: await this.iconCatalog(input.icon),
      }),
    );
  }

  async createCategorySuggestions(
    userId: string,
    input: { keys?: string[]; owner: OwnerType; ownerId: string },
    language: 'en-US' | 'pt-BR',
  ) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const categories = await this.createStockCategorySuggestionsUseCase.execute({
      ...input,
      accessibleOwners,
      language,
    });

    return { items: categories.map((category) => toCategoryOutput(category)) };
  }

  async createLocation(userId: string, input: CreateStockLocationApiInput) {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return toLocationOutput(
      await this.createStockLocationUseCase.execute({
        ...input,
        accessibleOwners,
        iconCatalog: await this.iconCatalog(input.icon),
      }),
    );
  }

  async createLocationSuggestions(
    userId: string,
    input: { keys?: string[]; owner: OwnerType; ownerId: string },
    language: 'en-US' | 'pt-BR',
  ) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const locations = await this.createStockLocationSuggestionsUseCase.execute({
      ...input,
      accessibleOwners,
      language,
    });

    return { items: locations.map((location) => toLocationOutput(location)) };
  }

  async createMovement(
    userId: string,
    itemId: string,
    input: CreateStockMovementApiInput,
    clientId?: string,
  ) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.createStockMovementUseCase.execute({
      ...input,
      accessibleOwners,
      clientId,
      itemId,
      userId,
    });

    return {
      item: toItemOutput(result.item),
      movements: await this.toMovementOutputs(
        userId,
        result.item.item,
        result.movements,
        accessibleOwners,
      ),
    };
  }

  async delete(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    await this.deleteStockItemUseCase.execute({ accessibleOwners, id });
  }

  async deleteCategory(userId: string, id: string, moveTo?: string): Promise<void> {
    await this.deleteStockCategoryUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      moveTo,
    });
  }

  async deleteLocation(userId: string, id: string, moveTo?: string): Promise<void> {
    await this.deleteStockLocationUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      moveTo,
    });
  }

  async findAll(
    userId: string,
    query: {
      categoryId?: string[];
      locationId?: string[];
      ownerId?: string;
      q?: string;
      today?: string;
    },
  ): Promise<StockListItemApiOutput[]> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const views = await this.getStockItemsUseCase.execute({
      accessibleOwners,
      categoryIds: query.categoryId,
      locationIds: query.locationId,
      ownerId: query.ownerId,
      q: query.q,
      today: query.today,
    });

    return views.map((view) => toListItemOutput(view));
  }

  // Spec 123 FR 25: 204 on both; the dismissal hides the warning of that lot until it moves or the leftover grows.
  async dismissLeftover(userId: string, lotId: string, dismissed: boolean): Promise<void> {
    await this.dismissLeftoverUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      dismissed,
      lotId,
    });
  }

  // Spec 186 FR 16: the detail adds the routine tasks that take the item out (ONE labels read; the count comes from the same read).
  async findById(userId: string, id: string, today?: string): Promise<StockItemDetailApiOutput> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const view = await this.getStockItemByIdUseCase.execute({ accessibleOwners, id, today });
    const { links } = await this.getRoutineStockLabelsUseCase.execute({
      accessibleOwners,
      itemIds: [id],
    });
    const routineTasks = (links.get(id) ?? []).map((link) => ({
      frequency: link.frequency,
      quantity: link.quantity.toFixed(3),
      routineColor: link.routineColor,
      routineId: link.routineId,
      routineName: link.routineName,
      taskId: link.taskId,
      taskName: link.taskName,
      unit: link.unit as StockUnits,
    }));

    return { ...toItemOutput(view), routineTaskCount: routineTasks.length, routineTasks };
  }

  async findCategories(
    userId: string,
    query: { includeArchived: boolean; owner?: OwnerType; ownerId?: string },
  ) {
    const rows = await this.getStockCategoriesUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });
    const nodes = new Map<string, StockCategoryNodeOutput>(
      rows.map(({ category, effectiveFinanceCategoryId, itemCount }) => [
        category.id,
        {
          children: [],
          color: category.color,
          effectiveFinanceCategoryId: effectiveFinanceCategoryId ?? null,
          financeCategoryId: category.financeCategoryId ?? null,
          icon: category.icon,
          id: category.id,
          itemCount,
          name: category.name,
          owner: category.owner,
          ownerId: category.ownerId,
          parentId: category.parentId ?? null,
          status: category.status,
        },
      ]),
    );
    const roots: StockCategoryNodeOutput[] = [];

    for (const node of nodes.values()) {
      const parent = node.parentId ? nodes.get(node.parentId) : undefined;

      (parent ? parent.children : roots).push(node);
    }

    return { items: roots };
  }

  // Spec 123 FR 30: `owner` is accepted for symmetry with the other lists; the id decides (no owner = "Todas").
  async findConsumptionWeeks(userId: string, id: string, today?: string) {
    const weeks = await this.getConsumptionWeeksUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      today,
    });

    return {
      weeks: weeks.map((week) => ({
        excluded: week.excluded,
        quantity: week.quantity,
        start: day(week.start),
      })),
    };
  }

  async findFrequent(userId: string, query: { limit?: number; today?: string }) {
    const views = await this.getFrequentStockItemsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      limit: query.limit,
      today: query.today,
    });

    return { items: views.map((view) => toListItemOutput(view)) };
  }

  async findLocationById(userId: string, id: string) {
    const { itemCount, location, path } = await this.getStockLocationByIdUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return toLocationOutput(location, itemCount, path);
  }

  async findLocations(
    userId: string,
    query: { includeArchived: boolean; owner?: OwnerType; ownerId?: string },
  ) {
    const rows = await this.getStockLocationsUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    const nodes = new Map<string, StockLocationNodeOutput>(
      rows.map(({ itemCount, location }) => [
        location.id,
        {
          children: [],
          color: location.color,
          icon: location.icon,
          id: location.id,
          itemCount,
          name: location.name,
          owner: location.owner,
          ownerId: location.ownerId,
          parentId: location.parentId ?? null,
          status: location.status,
        },
      ]),
    );
    const roots: StockLocationNodeOutput[] = [];

    for (const node of nodes.values()) {
      const parent = node.parentId ? nodes.get(node.parentId) : undefined;

      (parent ? parent.children : roots).push(node);
    }

    return { items: roots };
  }

  async findMovements(userId: string, itemId: string, cursor?: string) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const page = await this.getStockMovementsUseCase.execute({ accessibleOwners, cursor, itemId });

    return {
      items: await this.toMovementOutputs(userId, page.owner, page.items, accessibleOwners),
      nextCursor: page.nextCursor,
    };
  }

  async findWaste(userId: string, query: { month?: string; ownerId?: string; topLimit?: 'all' }) {
    return this.getWasteUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      month: query.month,
      ownerId: query.ownerId,
      topLimit: query.topLimit,
    }) as Promise<WasteApiOutput>;
  }

  // Spec 186 FR 20: the routine tasks of another owner stop taking the item out (ONE labels read).
  async ownerChangePreview(userId: string, id: string, owner: OwnerType, ownerId: string) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const preview = await this.getOwnerChangePreviewUseCase.execute({
      accessibleOwners,
      id,
      owner,
      ownerId,
    });
    const { links } = await this.getRoutineStockLabelsUseCase.execute({
      accessibleOwners,
      itemIds: [id],
    });

    return {
      ...preview,
      routineLinksRemoved: (links.get(id) ?? [])
        .filter((link) => link.ownerType !== owner || link.ownerId !== ownerId)
        .map((link) => ({ taskId: link.taskId, taskName: link.taskName })),
    };
  }

  async setGestureExpiration(
    userId: string,
    gestureId: string,
    input: { expirationDate: string; today?: string },
  ) {
    return {
      item: toItemOutput(
        await this.setGestureExpirationUseCase.execute({
          ...input,
          accessibleOwners: await this.getAccessibleOwners(userId),
          gestureId,
          userId,
        }),
      ),
    };
  }

  async suggest(userId: string, query: { owner?: OwnerType; ownerId?: string; q: string }) {
    const suggestions = await this.suggestStockItemsUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return {
      items: suggestions.map((suggestion) => ({ ...suggestion, brand: suggestion.brand ?? null })),
    };
  }

  async undoGesture(userId: string, gestureId: string) {
    return {
      item: toItemOutput(
        await this.undoStockGestureUseCase.execute({
          accessibleOwners: await this.getAccessibleOwners(userId),
          gestureId,
          userId,
        }),
      ),
    };
  }

  async update(
    userId: string,
    id: string,
    input: UpdateStockItemApiInput,
  ): Promise<StockItemApiOutput> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    if (input.owner === undefined || input.ownerId === undefined) {
      return toItemOutput(
        await this.updateStockItemUseCase.execute({ ...input, accessibleOwners, id }),
      );
    }

    const { owner, ownerId } = input;
    const [current] = await this.getItemsStockSnapshotUseCase.execute({
      accessibleOwners,
      itemIds: [id],
    });

    // Spec 186 FR 20: an owner change removes the links of routines that belong to another owner, in the same transaction, and
    // the scheduled demand of the tasks that lost a link follows.
    return this.db.runInTransaction(async () => {
      if (current !== undefined && (current.owner !== owner || current.ownerId !== ownerId)) {
        const { removed } = await this.removeStockLinksUseCase.execute({
          itemId: id,
          owner,
          ownerId,
        });

        if (removed.length > 0) {
          const { rows, sources } = await this.getTasksStockDemandsUseCase.execute({
            taskIds: removed.map((task) => task.taskId),
            today: new Date().toISOString().slice(0, 10),
          });

          await this.setScheduledDemandsUseCase.execute({
            rows: rows.map((row) => ({ ...row, unit: row.unit as StockUnits })),
            sources,
          });
        }
      }

      return toItemOutput(
        await this.updateStockItemUseCase.execute({ ...input, accessibleOwners, id }),
      );
    });
  }

  async updateCategory(userId: string, id: string, input: UpdateStockCategoryApiInput) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const financeCategories = input.financeCategoryId
      ? await this.getFinanceCategories(
          accessibleOwners,
          await this.ownerIdOfCategory(accessibleOwners, id),
        )
      : undefined;

    return toCategoryOutput(
      await this.updateStockCategoryUseCase.execute({
        ...input,
        accessibleOwners,
        financeCategories,
        iconCatalog: await this.iconCatalog(input.icon),
        id,
      }),
    );
  }

  async updateLocation(userId: string, id: string, input: UpdateStockLocationApiInput) {
    return toLocationOutput(
      await this.updateStockLocationUseCase.execute({
        ...input,
        accessibleOwners: await this.getAccessibleOwners(userId),
        iconCatalog: await this.iconCatalog(input.icon),
        id,
      }),
    );
  }

  // Resolved on every request: the caller plus every family they own or joined (spec 005, C1).
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  // The finance categories the owner can use, as the rules need them (type and archived flag).
  // Spec 125 section 6: the names of the shared icon catalog, read only when a request sends an icon.
  private async getFinanceCategories(accessibleOwners: OwnerAccess[], ownerId: string) {
    const categories = await this.getCategoriesUseCase.execute({
      accessibleOwners,
      ownerIds: [ownerId],
    });

    return categories.map((category) => ({
      archived: category.status === AccountStatus.ARCHIVED,
      id: category.id,
      isExpense: category.type === TransactionType.EXPENSE,
    }));
  }

  private async iconCatalog(icon: string | undefined): Promise<string[] | undefined> {
    if (icon === undefined) {
      return undefined;
    }

    const icons = await this.getCategoryIconsUseCase.execute({});

    return icons.map((entry) => entry.name);
  }

  // The owner of a stock category, to scope the finance categories of an update (404 stays the use case's job).
  private async ownerIdOfCategory(accessibleOwners: OwnerAccess[], id: string): Promise<string> {
    for (const owner of accessibleOwners) {
      const rows = await this.getStockCategoriesUseCase.execute({
        accessibleOwners,
        includeArchived: true,
        owner: owner.owner,
        ownerId: owner.ownerId,
      });

      if (rows.some((row) => row.category.id === id)) {
        return owner.ownerId;
      }
    }

    return accessibleOwners[0].ownerId;
  }

  // FR "Ownership": a movement's author shows only while still a member of the item's owner ("Ex-membro" otherwise).
  private async currentMemberIds(
    userId: string,
    item: { owner: OwnerType; ownerId: string },
  ): Promise<Set<string>> {
    if (item.owner === OwnerType.USER) {
      return new Set([item.ownerId]);
    }

    try {
      const members = await this.getFamilyMembersUseCase.execute({
        familyId: item.ownerId,
        userId,
      });

      return new Set(members.flatMap((member) => (member.userId ? [member.userId] : [])));
    } catch {
      return new Set();
    }
  }

  private async toMovementOutputs(
    userId: string,
    item: { owner: OwnerType; ownerId: string },
    movements: StockMovementEntity[],
    accessibleOwners: OwnerAccess[],
  ) {
    // Spec 186 FR 18: ONE labels read when the page has a ROUTINE movement; the done-by names join the author lookup.
    const routineMarkIds = [
      ...new Set(
        movements.flatMap((movement) =>
          movement.reason === StockMovementReasons.ROUTINE && movement.routineMarkId
            ? [movement.routineMarkId]
            : [],
        ),
      ),
    ];
    const labels =
      routineMarkIds.length === 0
        ? new Map<string, RoutineMarkLabel>()
        : (
            await this.getRoutineStockLabelsUseCase.execute({
              accessibleOwners,
              markIds: routineMarkIds,
            })
          ).marks;
    const authorIds = [
      ...new Set([
        ...[...labels.values()].flatMap((label) => label.doneById ?? []),
        ...movements.flatMap((movement) => movement.userId ?? []),
      ]),
    ];
    const [users, memberIds] = await Promise.all([
      this.findUsersByIdsUseCase.execute({ ids: authorIds }),
      this.currentMemberIds(userId, item),
    ]);
    const names = new Map(users.map((user) => [user.id, user.name]));

    return movements.map((movement) => {
      const name = movement.userId ? names.get(movement.userId) : undefined;

      return {
        brandId: movement.brandId ?? null,
        createdAt: movement.createdAt.toISOString(),
        currency: movement.currency ?? null,
        id: movement.id,
        lotId: movement.lotId,
        note: movement.note ?? null,
        quantity: movement.quantity,
        reason: movement.reason ?? null,
        ...(movement.reason === StockMovementReasons.ROUTINE
          ? { routine: this.toRoutineRef(movement, labels, names) }
          : {}),
        type: movement.type,
        unitPriceCents: movement.unitPriceCents ?? null,
        user:
          movement.userId && name !== undefined && memberIds.has(movement.userId)
            ? { id: movement.userId, name }
            : null,
        valueCents: movement.valueCents ?? null,
        valueSource: movement.valueSource ?? null,
      };
    });
  }

  // A ROUTINE movement whose mark or task is gone (or never recorded) shows as "Routine (deleted)"; the name is never an e-mail.
  private toRoutineRef(
    movement: StockMovementEntity,
    labels: Map<string, RoutineMarkLabel>,
    names: Map<string, string>,
  ) {
    const label = movement.routineMarkId ? labels.get(movement.routineMarkId) : undefined;

    if (!label) {
      return { deleted: true as const };
    }

    return {
      doneByName: label.doneById ? (names.get(label.doneById) ?? null) : null,
      dueDate: label.dueDate,
      routineId: label.routineId,
      taskId: label.taskId,
      taskName: label.taskName,
    };
  }
}
