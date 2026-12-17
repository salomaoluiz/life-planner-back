import { Injectable } from '@nestjs/common';

import {
  CompareApiType,
  CompareCandidatesApiType,
  ReportApiType,
} from '@api/travel/v1/dto/trip-report.dto';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import {
  exchangeResultOf,
  TripWalletValuationService,
  valuationOfFigures,
} from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryAncestorsUseCase } from '@finance/application/use-case/GetCategoryAncestorsUseCase';
import { GetTripBudgetRowsUseCase } from '@finance/application/use-case/GetTripBudgetRowsUseCase';
import { GetTripIofPaidUseCase } from '@finance/application/use-case/GetTripIofPaidUseCase';
import { GetTripsDetailRowsUseCase } from '@finance/application/use-case/GetTripsDetailRowsUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { TripDetailRow, TripWalletValuation } from '@finance/domain/entity/TripLink';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { CompareTripsUseCase } from '@travel/application/use-case/CompareTripsUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { ListCompareCandidatesUseCase } from '@travel/application/use-case/ListCompareCandidatesUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripBudgetState } from '@travel/domain/enum';
import { budgetStateOf, computeBudgetProgress } from '@travel/domain/service/TripBudgetProgress';
import { buildCategoryRows, markExtremes } from '@travel/domain/service/TripComparison';
import { buildTripReport, ReportRow } from '@travel/domain/service/TripReport';

type Access = FinanceOwnerAccess & OwnerAccess;

function bpOf(used: number, total: number): number {
  return total > 0 ? Math.max(0, Math.round((used * 10_000) / total)) : 0;
}
function budgetTotalOf(budget: null | TripBudgetEntity): number {
  return budget
    ? budget.lines.reduce((sum, line) => sum + line.amount, 0) + (budget.otherAmount ?? 0)
    : 0;
}
function toReportRow(row: TripDetailRow): ReportRow {
  return {
    brl: row.brl,
    categoryId: row.categoryId,
    currency: row.currency,
    date: row.date,
    original: row.original,
    payerKind: row.owner === OwnerType.FAMILY ? 'FAMILY' : 'USER',
    payerUserId: row.owner === OwnerType.USER ? row.ownerId : null,
    system: row.system,
  };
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

// Spec 148: the trip report and the comparison. The API resolves the caller, reads the rows in finance ONCE and hands
// the pure travel services (`TripReport`, `TripComparison`, `TripBudgetProgress`) what they need; no rule lives here.
@Injectable()
export class TripReportService {
  constructor(
    private readonly getTripBudgetUseCase: GetTripBudgetUseCase,
    private readonly compareTripsUseCase: CompareTripsUseCase,
    private readonly listCompareCandidatesUseCase: ListCompareCandidatesUseCase,
    private readonly getTripBudgetRowsUseCase: GetTripBudgetRowsUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
    private readonly getTripsDetailRowsUseCase: GetTripsDetailRowsUseCase,
    private readonly getCategoryAncestorsUseCase: GetCategoryAncestorsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly tripBudgetService: TripBudgetService,
    private readonly getTripIofPaidUseCase: GetTripIofPaidUseCase,
  ) {}

  async candidates(userId: string, query: { cursor?: string }): Promise<CompareCandidatesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.listCompareCandidatesUseCase.execute({
      accessibleOwners,
      cursor: query.cursor,
    });

    return {
      defaultIds: result.defaultIds,
      items: result.items.map((trip) => {
        const planned = requirePlanned(trip);

        return {
          endDate: planned.endDate,
          id: trip.id,
          name: trip.name,
          startDate: planned.startDate,
          status: trip.status,
        };
      }),
      nextCursor: result.nextCursor,
    };
  }

  async compare(userId: string, query: { ids: string[]; today?: string }): Promise<CompareApiType> {
    const today = query.today ?? utcToday();
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budgets, trips } = await this.compareTripsUseCase.execute({
      accessibleOwners,
      ids: query.ids,
    });
    trips.forEach((trip) => requirePlanned(trip));
    const wallets: Record<string, TripWalletValuation> = {};

    for (const trip of trips) {
      const wallet = await this.tripWalletValuationService.valuationOf(
        accessibleOwners,
        trip,
        today,
      );

      if (wallet) {
        wallets[trip.id] = wallet;
      }
    }

    const detail = await this.getTripsDetailRowsUseCase.execute({
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      tripIds: trips.map((trip) => trip.id),
      wallets,
    });
    const parents = await this.getCategoryAncestorsUseCase.execute({
      categoryIds: Object.values(detail.rows).flatMap((rows) =>
        rows.flatMap((row) => (row.categoryId && !row.system ? [row.categoryId] : [])),
      ),
    });
    const reports = trips.map((trip) => {
      const planned = requirePlanned(trip);

      return {
        report: buildTripReport({
          endDate: planned.endDate,
          minorFactor: minorUnitFactor,
          parents,
          rows: detail.rows[trip.id].map(toReportRow),
          startDate: planned.startDate,
          status: trip.status,
          today,
          travelerCount: trip.travelers.length,
          tripCurrency: trip.currency,
        }),
        trip,
      };
    });
    const rootIds = reports.flatMap(({ report }) =>
      report.categories.flatMap((category) => (category.categoryId ? [category.categoryId] : [])),
    );
    // A root the caller cannot read has no name here: it joins "No category" instead of leaking the name.
    const names = new Map(
      (await this.tripBudgetService.lookups(accessibleOwners, rootIds)).map((category) => [
        category.id,
        category.name,
      ]),
    );
    const rows = trips.map((trip) => {
      const budgetTotal = budgetTotalOf(budgets[trip.id] ?? null);
      const found = reports.find((entry) => entry.trip.id === trip.id)!.report;

      return {
        budgetUsedBp: budgetTotal > 0 ? bpOf(found.summary.total, budgetTotal) : null,
        days: found.summary.days,
        id: trip.id,
        name: trip.name,
        partial: found.partial,
        perDay: found.summary.perDay,
        perPerson: found.summary.perPerson,
        perPersonPerDay: found.summary.perPersonPerDay,
        status: trip.status,
        total: found.summary.total,
        travelers: Math.max(1, trip.travelers.length),
      };
    });
    function metric(key: 'budgetUsedBp' | 'perDay' | 'perPerson' | 'perPersonPerDay' | 'total') {
      return markExtremes(Object.fromEntries(rows.map((row) => [row.id, row[key]])));
    }

    return {
      categories: buildCategoryRows(
        reports.flatMap(({ report, trip }) =>
          report.categories.map((category) => ({
            amount: category.amount,
            name: category.categoryId ? (names.get(category.categoryId) ?? null) : null,
            tripId: trip.id,
          })),
        ),
        Object.fromEntries(rows.map((row) => [row.id, row.days])),
      ),
      marks: {
        budgetUsedBp: metric('budgetUsedBp'),
        perDay: metric('perDay'),
        perPerson: metric('perPerson'),
        perPersonPerDay: metric('perPersonPerDay'),
        total: metric('total'),
      },
      trips: rows,
    };
  }

  async report(userId: string, id: string, query: { today: string }): Promise<ReportApiType> {
    const { today } = query;
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { budget, trip } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id });
    const planned = requirePlanned(trip);
    const figures = await this.tripWalletValuationService.figures(accessibleOwners, trip, today);
    const rows = await this.getTripBudgetRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      detail: true,
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      today,
      trip: tripRef(trip),
      wallet: valuationOfFigures(figures),
    });
    const iofPaid = await this.getTripIofPaidUseCase.execute({ accessibleOwners, tripId: trip.id });
    const detail = rows.detail ?? [];
    const lines = budget?.lines ?? [];
    const parents = await this.getCategoryAncestorsUseCase.execute({
      categoryIds: [
        ...lines.map((line) => line.categoryId),
        ...detail.flatMap((row) => (row.categoryId && !row.system ? [row.categoryId] : [])),
      ],
    });
    const report = buildTripReport({
      endDate: planned.endDate,
      minorFactor: minorUnitFactor,
      parents,
      rows: detail.map(toReportRow),
      startDate: planned.startDate,
      status: trip.status,
      today,
      travelerCount: trip.travelers.length,
      tripCurrency: trip.currency,
    });
    const names = new Map(trip.travelers.flatMap((t) => (t.userId ? [[t.userId, t.name]] : [])));
    const categoryIds = [
      ...report.categories.flatMap((category) => [
        ...(category.categoryId ? [category.categoryId] : []),
        ...category.children.map((child) => child.categoryId),
      ]),
      ...lines.map((line) => line.categoryId),
    ];
    const categories = await this.tripBudgetService.lookups(accessibleOwners, categoryIds);

    return {
      budget: budget ? this.budgetOf(budget, parents, rows.sums) : null,
      categories: report.categories,
      closedAt: trip.closedAt ? trip.closedAt.toISOString() : null,
      currencies: report.currencies,
      days: report.days,
      // Spec 162 FR 23: shown beside the totals, never added to them.
      exchangeResult: exchangeResultOf(figures),
      iofPaid,
      lookups: {
        categories: categories.map((category) => ({
          color: category.color,
          icon: category.icon,
          id: category.id,
          name: category.name,
          parentId: parents.get(category.id) ?? null,
        })),
        users: report.payers.flatMap((payer) =>
          payer.userId ? [{ id: payer.userId, name: names.get(payer.userId) ?? '' }] : [],
        ),
      },
      partial: report.partial,
      payers: report.payers,
      phases: report.phases,
      summary: {
        approxMissing: rows.approxMissing,
        averageSoFar: report.summary.averageSoFar,
        days: report.summary.days,
        estimated: rows.sums.reduce((sum, row) => sum + row.estimated, 0),
        perDay: report.summary.perDay,
        perPerson: report.summary.perPerson,
        perPersonPerDay: report.summary.perPersonPerDay,
        plannedStillToCome: Math.max(
          0,
          rows.sums.reduce((sum, row) => sum + row.planned, 0),
        ),
        total: report.summary.total,
      },
      trip: {
        currency: trip.currency,
        endDate: planned.endDate,
        id: trip.id,
        name: trip.name,
        startDate: planned.startDate,
        status: trip.status,
        travelerCount: trip.travelers.length,
      },
    };
  }

  // FR 9: planned × actual on the 146 matching rules, the state from the actual amount only.
  private budgetOf(
    budget: TripBudgetEntity,
    parents: Map<string, null | string>,
    sums: {
      categoryId: null | string;
      estimated: number;
      planned: number;
      spent: number;
      system: boolean;
    }[],
  ): NonNullable<ReportApiType['budget']> {
    const progress = computeBudgetProgress({
      lines: budget.lines,
      otherAmount: budget.otherAmount,
      parents,
      rows: sums.map((sum) => ({ ...sum, planned: 0 })),
    });
    const total = budgetTotalOf(budget);

    return {
      lines: progress.lines.map((line) => ({
        actual: line.spent,
        budgeted: line.amount,
        categoryId: line.categoryId,
        difference: line.spent - line.amount,
        lineId: line.id,
        state: budgetStateOf(line.spent, line.amount),
      })),
      other: {
        actual: progress.other.spent,
        budgeted: progress.other.amount,
        difference:
          progress.other.amount === null ? null : progress.other.spent - progress.other.amount,
        state:
          progress.other.amount === null
            ? TripBudgetState.NONE
            : budgetStateOf(progress.other.spent, progress.other.amount),
      },
      total,
      usedBp: bpOf(progress.total.spent, total),
    };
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
