import { Injectable } from '@nestjs/common';

import { DayApiType } from '@api/travel/v1/dto/trip-day.dto';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { toExpenseOutput } from '@api/travel/v1/trip-expense.service';
import {
  TripWalletValuationService,
  valuationOfFigures,
} from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { computeDailyAllowance } from '@travel/domain/service/TripDailyAllowance';
import { dayWindowOf } from '@travel/domain/service/TripDayWindow';
import { heldValue } from '@travel/domain/service/TripWalletMath';

type Access = FinanceOwnerAccess & OwnerAccess;

const PANEL_ROWS = 5;

// Spec 147: the API resolves the caller and the trip, reads the per-day sums in finance ONCE and hands the pure
// allowance service what it needs; every rule lives in the domain services.
@Injectable()
export class TripDayService {
  constructor(
    private readonly getTripBudgetUseCase: GetTripBudgetUseCase,
    private readonly getTripBudgetRowsUseCase: GetTripBudgetRowsUseCase,
    private readonly getCategoryAncestorsUseCase: GetCategoryAncestorsUseCase,
    private readonly findTripRowsUseCase: FindTripRowsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly tripBudgetService: TripBudgetService,
    private readonly tripWalletValuationService: TripWalletValuationService,
  ) {}

  async get(
    userId: string,
    id: string,
    query: { summary: boolean; today: string },
  ): Promise<DayApiType> {
    const { summary, today } = query;
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const loaded = await this.getTripBudgetUseCase.execute({
      accessibleOwners,
      id,
    });
    const { budget, readOnly } = loaded;
    const trip = requirePlanned(loaded.trip);
    const window = dayWindowOf(trip, today);

    if (!window.available) {
      return { available: false, reason: window.reason };
    }

    const tripRef = {
      endDate: trip.endDate,
      id: trip.id,
      owner: trip.owner,
      ownerId: trip.ownerId,
      startDate: trip.startDate,
    };
    const figures = await this.tripWalletValuationService.figures(accessibleOwners, trip, today);
    const wallet = valuationOfFigures(figures);
    const rows = await this.getTripBudgetRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      byDate: true,
      // Spec 145 rule 21: ONE batched rate read, only when a row is in another currency.
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      today,
      trip: tripRef,
      wallet,
    });
    const dated = rows.dated ?? [];
    const lines = budget?.lines ?? [];
    const parents = await this.getCategoryAncestorsUseCase.execute({
      categoryIds: [
        ...lines.map((line) => line.categoryId),
        ...dated.flatMap((sum) => (sum.categoryId && !sum.system ? [sum.categoryId] : [])),
        ...rows.sums.flatMap((sum) => (sum.categoryId && !sum.system ? [sum.categoryId] : [])),
      ],
    });
    const result = computeDailyAllowance({
      dated,
      daysLeft: window.daysLeft,
      endDate: trip.endDate,
      lines,
      otherAmount: budget?.otherAmount ?? null,
      otherInDaily: budget?.otherInDaily ?? true,
      parents,
      planned: rows.sums,
      startDate: trip.startDate,
      today,
    });
    const allowance = result.allowance
      ? {
          ...result.allowance,
          ...(await this.destinationOf(trip, result.allowance.leftToday, today, userId)),
        }
      : null;
    const base = {
      allowance,
      approxMissing: rows.approxMissing,
      available: true as const,
      date: today,
      dayNumber: window.dayNumber,
      daysLeft: window.daysLeft,
      exhaustedBy: result.exhaustedBy,
      fallback: result.fallback,
      readOnly,
      state: result.state,
      totalDays: window.totalDays,
    };

    if (summary) {
      return base;
    }

    const todayRows = await this.findTripRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      date: today,
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      today,
      trip: tripRef,
      wallet,
    });
    const names = new Map<string, string>();

    for (const traveler of trip.travelers) {
      if (traveler.userId) {
        names.set(traveler.userId, traveler.name);
      }
    }

    const extraCategories = await this.tripBudgetService.lookups(
      accessibleOwners,
      result.outsideDaily.categoryIds,
    );
    const categories = new Map(todayRows.categories.map((category) => [category.id, category]));

    for (const category of extraCategories) {
      if (!categories.has(category.id)) {
        categories.set(category.id, {
          color: category.color,
          icon: category.icon,
          id: category.id,
          name: category.name,
        });
      }
    }

    return {
      ...base,
      days: result.days,
      lookups: {
        categories: [...categories.values()],
        travelers: trip.travelers.flatMap((traveler) =>
          traveler.userId ? [{ id: traveler.userId, name: traveler.name }] : [],
        ),
      },
      outsideDaily: result.outsideDaily,
      // Spec 162 FR 19: the wallets of the trip the caller can read, valued at their average cost.
      ...(figures && figures.marks.size > 0
        ? {
            wallets: [...figures.marks.keys()].map((accountId) => ({
              accountId,
              approxBrl: heldValue(
                [
                  {
                    average: figures.averages[accountId] ?? null,
                    balance: figures.balances[accountId] ?? 0,
                  },
                ],
                figures.factor,
              ).brl,
              balance: figures.balances[accountId] ?? 0,
              name: figures.accounts.get(accountId)?.name ?? '',
            })),
          }
        : {}),
      today: {
        count: todayRows.count,
        rows: todayRows.items.slice(0, PANEL_ROWS).map((item) => toExpenseOutput(item, names)),
      },
    };
  }

  // FR 13: display only. Positive left shows what is left; negative shows the excess.
  private async destinationOf(
    trip: Parameters<TripBudgetService['destinationRemaining']>[0],
    leftToday: number,
    today: string,
    userId: string,
  ) {
    const destination = await this.tripBudgetService.destinationRemaining(
      trip,
      Math.abs(leftToday),
      today,
      userId,
    );

    return destination ? { destination } : {};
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
}
