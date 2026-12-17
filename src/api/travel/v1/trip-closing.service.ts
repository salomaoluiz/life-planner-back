import { Injectable } from '@nestjs/common';

import { ClosingGroupApiType, ClosingViewApiType } from '@api/travel/v1/dto/trip-closing.dto';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { FindTripUnpaidRowsUseCase } from '@finance/application/use-case/FindTripUnpaidRowsUseCase';
import { GetTripEstimatedGroupsUseCase } from '@finance/application/use-case/GetTripEstimatedGroupsUseCase';
import { GetTripIofPaidUseCase } from '@finance/application/use-case/GetTripIofPaidUseCase';
import { EstimatedGroup } from '@finance/domain/service/EstimatedGroups';
import { averageEstimateRate } from '@finance/domain/service/InvoiceCheck';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import {
  GetTripClosingBaseUseCase,
  TripClosingBase,
} from '@travel/application/use-case/GetTripClosingBaseUseCase';
import { SetTripClosingPreferenceUseCase } from '@travel/application/use-case/SetTripClosingPreferenceUseCase';
import { SetTripWalletLeftoverKeptUseCase } from '@travel/application/use-case/SetTripWalletLeftoverKeptUseCase';
import { SyncTripClosedUseCase } from '@travel/application/use-case/SyncTripClosedUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBookingStatus } from '@travel/domain/enum';
import { pendingItems } from '@travel/domain/service/TripClosing';
import { exchangeResult, heldValue } from '@travel/domain/service/TripWalletMath';

async function softly<T>(read: () => Promise<T>): Promise<null | T> {
  try {
    return await read();
  } catch {
    return null;
  }
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}
function withoutRows(group: EstimatedGroup) {
  const copy: Partial<EstimatedGroup> = { ...group };

  delete copy.rows;

  return copy as Omit<EstimatedGroup, 'rows'>;
}

// Spec 163 section 7: the API resolves the caller and aggregates the pieces the other trip screens already compute
// (finance estimates and unpaid rows, bookings, settlements, wallets, budget, goal); the rules live in the domains.
// A part that fails to read is `null` in the answer, never a failure of the whole view.
@Injectable()
export class TripClosingService {
  constructor(
    private readonly getTripClosingBaseUseCase: GetTripClosingBaseUseCase,
    private readonly setTripWalletLeftoverKeptUseCase: SetTripWalletLeftoverKeptUseCase,
    private readonly setTripClosingPreferenceUseCase: SetTripClosingPreferenceUseCase,
    private readonly syncTripClosedUseCase: SyncTripClosedUseCase,
    private readonly getTripEstimatedGroupsUseCase: GetTripEstimatedGroupsUseCase,
    private readonly findTripUnpaidRowsUseCase: FindTripUnpaidRowsUseCase,
    private readonly getTripIofPaidUseCase: GetTripIofPaidUseCase,
    private readonly findTripRowsUseCase: FindTripRowsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly tripBookingService: TripBookingService,
    private readonly tripBudgetService: TripBudgetService,
    private readonly tripSavingsGoalService: TripSavingsGoalService,
    private readonly tripSettlementService: TripSettlementService,
    private readonly tripWalletValuationService: TripWalletValuationService,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  private async accessibleOwners(userId: string): Promise<OwnerAccess[]> {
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

  private async build(
    userId: string,
    accessibleOwners: OwnerAccess[],
    base: TripClosingBase,
    today: string,
  ): Promise<ClosingViewApiType> {
    const trip = requirePlanned(base.trip);
    const [estimated, unpaid, bookings, settlementLines, figures, iofPaid, budget, goal, rows] =
      await Promise.all([
        this.getTripEstimatedGroupsUseCase.execute({
          accessibleOwners,
          today,
          tripId: trip.id,
          userId,
        }),
        this.findTripUnpaidRowsUseCase.execute({ accessibleOwners, today, tripId: trip.id }),
        softly(async () => this.tripBookingService.list(userId, trip.id, { today })),
        softly(async () => this.tripSettlementService.homeLines(accessibleOwners, trip.id)),
        softly(async () => this.tripWalletValuationService.figures(accessibleOwners, trip, today)),
        this.getTripIofPaidUseCase.execute({ accessibleOwners, tripId: trip.id }),
        softly(async () => this.tripBudgetService.get(userId, trip.id, today)),
        softly(async () => this.tripSavingsGoalService.get(userId, trip.id, today)),
        softly(async () =>
          this.findTripRowsUseCase.execute({
            accessibleOwners,
            actorUserId: userId,
            resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
            today,
            trip: {
              endDate: trip.endDate,
              id: trip.id,
              owner: trip.owner,
              ownerId: trip.ownerId,
              startDate: trip.startDate,
            },
            wallet: await this.tripWalletValuationService.valuationOf(
              accessibleOwners,
              trip,
              today,
            ),
          }),
        ),
      ]);
    const names = new Map(trip.travelers.flatMap((t) => (t.userId ? [[t.userId, t.name]] : [])));
    const owing = (bookings?.items ?? []).filter(
      (booking) =>
        booking.status !== TripBookingStatus.CANCELLED && (booking.payments.leftToPay ?? 0) > 0,
    );
    const kept = new Set(
      base.wallets.filter((wallet) => wallet.leftoverKeptAt).map((wallet) => wallet.accountId),
    );
    const leftovers = figures
      ? [...figures.marks.keys()].flatMap((accountId) => {
          const balance = figures.balances[accountId] ?? 0;

          if (balance <= 0 || kept.has(accountId)) {
            return [];
          }

          const held = heldValue(
            [{ average: figures.averages[accountId] ?? null, balance }],
            figures.factor,
          );

          return [
            {
              accountId,
              amount: balance,
              brl: held.brl,
              currency: trip.currency ?? '',
              name: figures.accounts.get(accountId)?.name ?? '',
            },
          ];
        })
      : [];
    const settlement = settlementLines?.[0];
    const pending = pendingItems({
      bookingsLeftToPay: owing.length,
      estimates: estimated.count + estimated.othersCount,
      leftovers: leftovers.length,
      settlementsPending: Boolean(settlement),
      unpaid: unpaid.length,
    });
    // FR 20: the trip as a whole (estimates of every owner) decides "Closed on".
    const wholePending = pendingItems({
      bookingsLeftToPay: owing.length,
      estimates: estimated.anyCount,
      leftovers: leftovers.length,
      settlementsPending: Boolean(settlement),
      unpaid: unpaid.length,
    });
    const closedAt = base.readOnly
      ? base.trip.closedAt
      : await this.syncTripClosedUseCase.execute({
          pendingTotal: wholePending.length,
          status: trip.status,
          tripId: trip.id,
        });
    const exchange = figures
      ? exchangeResult(figures.exchanges, figures.averages, figures.factor)
      : null;

    return {
      available: true,
      bookingsLeftToPay: bookings
        ? {
            count: owing.length,
            first: owing[0]
              ? {
                  bookingId: owing[0].id,
                  currency: owing[0].total?.currency ?? 'BRL',
                  leftToPay: owing[0].payments.leftToPay ?? 0,
                  title: owing[0].title,
                }
              : null,
          }
        : null,
      closedAt: closedAt ? closedAt.toISOString() : null,
      estimated: {
        count: estimated.count,
        estimatedBrl: estimated.estimatedBrl,
        groups: estimated.groups.map(withoutRows),
        others: estimated.others.map((other) => ({
          count: other.count,
          name: names.get(other.userId) ?? '',
          userId: other.userId,
        })),
        othersCount: estimated.othersCount,
      },
      iofBp: base.iofBp,
      leftovers,
      pendingTotal: pending.length,
      readOnly: base.readOnly,
      settlements: settlementLines
        ? {
            pending: Boolean(settlement),
            summary: settlement
              ? {
                  amount: settlement.amount,
                  debtorName: settlement.debtorName,
                  householdOwes: settlement.householdOwes,
                  moreCount: settlement.moreCount,
                }
              : null,
          }
        : null,
      status: trip.status,
      summary: {
        budget: budget?.budget
          ? {
              amount: budget.budget.total.amount,
              state: budget.budget.total.state,
              usedBp: budget.budget.total.usedBp,
            }
          : null,
        estimatesMayChange: rows?.approx.estimatedCount ?? estimated.anyCount,
        exchangeResult: exchange && exchange.exchanges > 0 ? { brl: exchange.brl } : null,
        iofPaid,
        savingsGoal: goal?.goal ? { reachedBp: goal.goal.percentBp, state: goal.goal.state } : null,
        totalBrl: rows?.approx.approxBrl ?? null,
      },
      unpaid: {
        count: unpaid.length,
        first: unpaid[0]
          ? {
              description: unpaid[0].description,
              transactionId: unpaid[0].id,
              value: unpaid[0].value,
            }
          : null,
      },
    };
  }

  // FR 3: the pending count of a trip the user reads, for the Home line and the trip detail.
  async group(
    userId: string,
    id: string,
    key: string,
    today = utcToday(),
  ): Promise<ClosingGroupApiType> {
    const accessibleOwners = await this.accessibleOwners(userId);
    const base = await this.getTripClosingBaseUseCase.execute({
      accessibleOwners,
      id,
      today,
      userId,
    });
    const estimated = await this.getTripEstimatedGroupsUseCase.execute({
      accessibleOwners,
      today,
      tripId: id,
      userId,
    });
    const found = estimated.groups.find((group) => group.key === key);

    if (!found) {
      return {
        averageRate: null,
        group: { count: 0, estimatedBrl: 0, key, kind: 'ACCOUNT', name: '' },
        iofBp: base.iofBp,
        rows: [],
      };
    }

    const { rows, ...group } = found;
    const currency = rows.find((row) => row.originalCurrency)?.originalCurrency ?? 'BRL';

    return {
      averageRate: averageEstimateRate(
        rows.flatMap((row) =>
          row.originalAmount === null
            ? []
            : [{ originalAmount: row.originalAmount, value: row.value }],
        ),
        currency,
      ),
      group,
      iofBp: base.iofBp,
      rows: rows.map((row) => ({
        date: row.date,
        description: row.description,
        fxRate: row.fxRate,
        id: row.id,
        invoicePaid: row.invoicePaid,
        originalAmount: row.originalAmount,
        originalCurrency: row.originalCurrency,
        value: row.value,
      })),
    };
  }

  async pendingTotal(
    userId: string,
    accessibleOwners: OwnerAccess[],
    id: string,
    today: string,
  ): Promise<null | number> {
    const base = await softly(async () =>
      this.getTripClosingBaseUseCase.execute({ accessibleOwners, id, today, userId }),
    );

    if (!base) {
      return null;
    }

    return (await this.build(userId, accessibleOwners, base, today)).pendingTotal;
  }

  async setLeftoverKept(
    userId: string,
    id: string,
    accountId: string,
    kept: boolean,
    today = utcToday(),
  ): Promise<ClosingViewApiType> {
    await this.setTripWalletLeftoverKeptUseCase.execute({
      accessibleOwners: await this.accessibleOwners(userId),
      accountId,
      id,
      kept,
      userId,
    });

    return this.view(userId, id, today);
  }

  async setPreference(userId: string, iofBp: number): Promise<void> {
    await this.setTripClosingPreferenceUseCase.execute({ iofBp, userId });
  }

  async view(userId: string, id: string, today = utcToday()): Promise<ClosingViewApiType> {
    const accessibleOwners = await this.accessibleOwners(userId);
    const base = await this.getTripClosingBaseUseCase.execute({
      accessibleOwners,
      id,
      today,
      userId,
    });

    return this.build(userId, accessibleOwners, base, today);
  }
}
