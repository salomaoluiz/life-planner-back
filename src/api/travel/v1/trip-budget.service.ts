import { Injectable } from '@nestjs/common';

import {
  BudgetResponseApiType,
  CategoryLookupApiType,
  MovePreviewApiType,
  SuggestionsApiType,
} from '@api/travel/v1/dto/trip-budget.dto';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAllowedBudgetCategoriesUseCase } from '@finance/application/use-case/GetAllowedBudgetCategoriesUseCase';
import { GetCategoriesUseCase } from '@finance/application/use-case/GetCategoriesUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetPopularTripCategoriesUseCase } from '@finance/application/use-case/GetPopularTripCategoriesUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { TripBudgetRows } from '@finance/domain/entity/TripLink';
import { AccountStatus } from '@finance/domain/enum';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { DeleteTripBudgetUseCase } from '@travel/application/use-case/DeleteTripBudgetUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { PreviewTripSavingsMoveUseCase } from '@travel/application/use-case/PreviewTripSavingsMoveUseCase';
import { SetTripBudgetUseCase } from '@travel/application/use-case/SetTripBudgetUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { BUDGET_SUGGESTIONS_LIMIT, BudgetCategoryRefusal } from '@travel/domain/enum';
import {
  BudgetRowSum,
  computeBudgetProgress,
  lineCategoryOf,
} from '@travel/domain/service/TripBudgetProgress';
import { perDayOf } from '@travel/domain/service/TripDailyAllowance';
import { tripDaysOf } from '@travel/domain/service/TripDayWindow';

type Access = FinanceOwnerAccess & OwnerAccess;

function toSums(rows: TripBudgetRows): BudgetRowSum[] {
  return rows.sums.map((sum) => ({ ...sum }));
}
function tripRef(trip: TripEntity) {
  const planned = requirePlanned(trip);

  return {
    endDate: planned.endDate,
    id: planned.id,
    owner: planned.owner,
    ownerId: planned.ownerId,
    startDate: planned.startDate,
  };
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 146: the API resolves the caller and the trip, reads the sums in finance and hands the pure progress service
// what it needs; every rule lives in the use cases and the domain services.
@Injectable()
export class TripBudgetService {
  constructor(
    private readonly getTripBudgetUseCase: GetTripBudgetUseCase,
    private readonly setTripBudgetUseCase: SetTripBudgetUseCase,
    private readonly deleteTripBudgetUseCase: DeleteTripBudgetUseCase,
    private readonly getTripBudgetRowsUseCase: GetTripBudgetRowsUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
    private readonly getCategoryAncestorsUseCase: GetCategoryAncestorsUseCase,
    private readonly getAllowedBudgetCategoriesUseCase: GetAllowedBudgetCategoriesUseCase,
    private readonly getPopularTripCategoriesUseCase: GetPopularTripCategoriesUseCase,
    private readonly getCategoriesUseCase: GetCategoriesUseCase,
    private readonly getFxRateForDateUseCase: GetFxRateForDateUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly previewTripSavingsMoveUseCase: PreviewTripSavingsMoveUseCase,
  ) {}

  async get(userId: string, id: string, today = utcToday()): Promise<BudgetResponseApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budget, readOnly, trip } = await this.getTripBudgetUseCase.execute({
      accessibleOwners,
      id,
    });

    return this.build({ accessibleOwners, budget, readOnly, today, trip, userId });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.deleteTripBudgetUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async save(
    userId: string,
    id: string,
    body: {
      lines: { amount: number; categoryId: string; inDaily: boolean }[];
      otherAmount: null | number;
      otherInDaily: boolean;
    },
    today = utcToday(),
  ): Promise<BudgetResponseApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip: loaded } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id });
    const trip = requirePlanned(loaded);
    const allowed = await this.getAllowedBudgetCategoriesUseCase.execute({
      categoryIds: body.lines.map((line) => line.categoryId),
      owner: trip.owner,
      ownerId: trip.ownerId,
    });
    const saved = await this.setTripBudgetUseCase.execute({
      accessibleOwners,
      allowed: {
        allowed: allowed.allowed,
        refused: allowed.refused.map((item) => ({
          categoryId: item.categoryId,
          reason: BudgetCategoryRefusal[item.reason],
        })),
      },
      id,
      lines: body.lines,
      otherAmount: body.otherAmount,
      otherInDaily: body.otherInDaily,
    });

    return this.build({
      accessibleOwners,
      budget: saved.budget,
      readOnly: false,
      today,
      trip,
      userId,
    });
  }

  // FR 13: what the trip already spent without a line, then what the owner's other trips use most; only categories the
  // trip owner may use are suggested.
  async suggestions(userId: string, id: string): Promise<SuggestionsApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budget, trip: loaded } = await this.getTripBudgetUseCase.execute({
      accessibleOwners,
      id,
    });
    const trip = requirePlanned(loaded);
    const lines = new Set(budget?.lines.map((line) => line.categoryId));
    const rows = await this.readRows(accessibleOwners, userId, trip, utcToday());
    const spent = new Map<string, number>();

    for (const sum of rows.sums) {
      if (sum.categoryId && !sum.system && !lines.has(sum.categoryId)) {
        spent.set(sum.categoryId, (spent.get(sum.categoryId) ?? 0) + sum.spent + sum.planned);
      }
    }

    const inTrip = [...spent.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([categoryId]) => categoryId);
    const popular = await this.getPopularTripCategoriesUseCase.execute({
      excludeTripId: trip.id,
      limit: BUDGET_SUGGESTIONS_LIMIT * 4,
      owner: trip.owner,
      ownerId: trip.ownerId,
    });
    const pastCandidates = popular.filter(
      (categoryId) => !lines.has(categoryId) && !spent.has(categoryId),
    );
    const { allowed } = await this.getAllowedBudgetCategoriesUseCase.execute({
      categoryIds: [...inTrip, ...pastCandidates],
      owner: trip.owner,
      ownerId: trip.ownerId,
    });
    const usable = new Set(allowed);
    const usedInTrip = inTrip
      .filter((categoryId) => usable.has(categoryId))
      .slice(0, BUDGET_SUGGESTIONS_LIMIT);
    const pastTrips = pastCandidates
      .filter((categoryId) => usable.has(categoryId))
      .slice(0, BUDGET_SUGGESTIONS_LIMIT);

    return {
      lookups: { categories: await this.lookups(accessibleOwners, [...usedInTrip, ...pastTrips]) },
      pastTrips,
      usedInTrip,
    };
  }

  // FR 6: how many budget lines a move to `familyId` would remove.
  async movePreview(userId: string, id: string, familyId: string): Promise<MovePreviewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budget, trip } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id });
    requirePlanned(trip);
    const kept = await this.categoriesKeptByMove(budget, familyId);
    const savings = await this.previewTripSavingsMoveUseCase.execute({
      accessibleOwners,
      familyId,
      id,
    });

    return {
      budgetLinesRemoved: (budget?.lines ?? []).filter((line) => !kept.has(line.categoryId)).length,
      savingsSourcesRemoved: savings.sourcesRemoved,
      savingsTransferUnlinked: savings.transferUnlinked,
    };
  }

  // FR 6: the budget categories the family can keep (archived ones stay: history is kept).
  async keptCategoriesForMove(
    accessibleOwners: Access[],
    id: string,
    familyId: string,
  ): Promise<string[]> {
    const { budget } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id });

    return [...(await this.categoriesKeptByMove(budget, familyId))];
  }

  // FR 18: the categories a budget line (or Others) filters the expenses by, matching rows exactly as the progress does.
  private async build(params: {
    accessibleOwners: Access[];
    budget: null | TripBudgetEntity;
    readOnly: boolean;
    today: string;
    trip: TripEntity;
    userId: string;
  }): Promise<BudgetResponseApiType> {
    const { accessibleOwners, budget, readOnly, today, userId } = params;
    const trip = requirePlanned(params.trip);

    if (!budget) {
      return { budget: null, lookups: { categories: [] }, readOnly };
    }

    const rows = await this.readRows(accessibleOwners, userId, trip, today);
    const sums = toSums(rows);
    const parents = await this.getCategoryAncestorsUseCase.execute({
      categoryIds: [
        ...budget.lines.map((line) => line.categoryId),
        ...sums.flatMap((sum) => (sum.categoryId && !sum.system ? [sum.categoryId] : [])),
      ],
    });
    const inDaily = new Map(budget.lines.map((line) => [line.id, line.inDaily]));
    const progress = computeBudgetProgress({
      lines: budget.lines,
      otherAmount: budget.otherAmount,
      parents,
      rows: sums,
    });
    const categories = await this.lookups(accessibleOwners, [
      ...budget.lines.map((line) => line.categoryId),
      ...progress.lines.flatMap((line) => line.childHint),
    ]);
    const readable = new Set(categories.map((category) => category.id));
    const destinationRemaining = await this.destinationRemaining(
      trip,
      progress.total.remaining,
      today,
      userId,
    );

    return {
      budget: {
        lines: progress.lines.map((line) => ({
          ...line,
          childHint: line.childHint.filter((categoryId) => readable.has(categoryId)),
          inDaily: inDaily.get(line.id) ?? true,
        })),
        other: progress.other,
        otherInDaily: budget.otherInDaily,
        perDay: perDayOf({
          days: tripDaysOf(trip.startDate, trip.endDate),
          lines: budget.lines,
          otherAmount: budget.otherAmount,
          otherInDaily: budget.otherInDaily,
          totalAmount: progress.total.amount,
        }),
        total: {
          ...progress.total,
          approxMissing: rows.approxMissing,
          ...(destinationRemaining ? { destinationRemaining } : {}),
        },
        updatedAt: budget.updatedAt.toISOString(),
      },
      lookups: { categories },
      readOnly,
    };
  }

  private async categoriesKeptByMove(
    budget: null | TripBudgetEntity,
    familyId: string,
  ): Promise<Set<string>> {
    const ids = (budget?.lines ?? []).map((line) => line.categoryId);
    const { allowed, refused } = await this.getAllowedBudgetCategoriesUseCase.execute({
      categoryIds: ids,
      owner: OwnerType.FAMILY,
      ownerId: familyId,
    });

    return new Set([
      ...allowed,
      ...refused
        .filter((item) => item.reason === BudgetCategoryRefusal.ARCHIVED)
        .map((item) => item.categoryId),
    ]);
  }

  async expenseFilter(
    userId: string,
    id: string,
    budgetLineId: string,
  ): Promise<{ categoryIds?: string[]; excludeCategoryIds?: string[] }> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budget, trip: loaded } = await this.getTripBudgetUseCase.execute({
      accessibleOwners,
      id,
    });
    const trip = requirePlanned(loaded);
    const lines = budget?.lines ?? [];
    const rows = await this.readRows(accessibleOwners, userId, trip, utcToday());
    const categoryIds = [
      ...new Set(
        rows.sums.flatMap((sum) => (sum.categoryId && !sum.system ? [sum.categoryId] : [])),
      ),
    ];
    const parents = await this.getCategoryAncestorsUseCase.execute({
      categoryIds: [...categoryIds, ...lines.map((line) => line.categoryId)],
    });
    const lineCategories = new Set(lines.map((line) => line.categoryId));
    const matched = new Map(
      categoryIds.map((categoryId) => [
        categoryId,
        lineCategoryOf(categoryId, lineCategories, parents),
      ]),
    );

    if (budgetLineId === 'OTHER') {
      return {
        excludeCategoryIds: categoryIds.filter((categoryId) => matched.get(categoryId) !== null),
      };
    }

    const line = lines.find((item) => item.id === budgetLineId);

    return {
      categoryIds: categoryIds.filter(
        (categoryId) => line !== undefined && matched.get(categoryId) === line.categoryId,
      ),
    };
  }

  // FR 12: display only; a rate that cannot be fetched never breaks the response.
  async destinationRemaining(
    trip: TripEntity,
    remaining: number,
    today: string,
    userId: string,
  ): Promise<{ amount: number; currency: string; rate: string; rateDate: string } | undefined> {
    if (!trip.currency || remaining <= 0) {
      return undefined;
    }

    try {
      const view = await this.getFxRateForDateUseCase.execute({
        currency: trip.currency,
        date: today,
        today,
        userId,
      });
      const amount = Math.round(
        (remaining * minorUnitFactor(trip.currency)) / (100 * Number(view.rate)),
      );

      return { amount, currency: trip.currency, rate: view.rate, rateDate: view.date };
    } catch {
      return undefined;
    }
  }

  private async getAccessibleOwners(userId: string): Promise<Access[]> {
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

  // Categories the caller reads (names of other members' personal categories never leave the server).
  async lookups(
    accessibleOwners: Access[],
    categoryIds: string[],
  ): Promise<CategoryLookupApiType[]> {
    const wanted = new Set(categoryIds);

    if (wanted.size === 0) {
      return [];
    }

    const categories = await this.getCategoriesUseCase.execute({
      accessibleOwners,
      ownerIds: accessibleOwners.map((access) => access.ownerId),
    });

    return categories
      .filter((category) => wanted.has(category.id))
      .map((category) => ({
        archived: category.status === AccountStatus.ARCHIVED,
        color: category.iconColor,
        icon: category.icon,
        id: category.id,
        name: category.name,
      }));
  }

  private async readRows(
    accessibleOwners: Access[],
    userId: string,
    trip: TripEntity,
    today: string,
  ): Promise<TripBudgetRows> {
    return this.getTripBudgetRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      // Spec 145 rule 21: ONE batched rate read, only when a row is in another currency.
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      today,
      trip: tripRef(trip),
      wallet: await this.tripWalletValuationService.valuationOf(accessibleOwners, trip, today),
    });
  }
}
