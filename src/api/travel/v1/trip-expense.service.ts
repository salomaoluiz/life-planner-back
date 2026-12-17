import { Injectable } from '@nestjs/common';

import { CandidatesApiType, ExpensesApiType, LinkedApiType } from '@api/travel/v1/dto/trip.dto';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripLinkCandidatesUseCase } from '@finance/application/use-case/FindTripLinkCandidatesUseCase';
import {
  FindTripRowsUseCase,
  TripExpenseView,
} from '@finance/application/use-case/FindTripRowsUseCase';
import { LinkRowsToTripUseCase } from '@finance/application/use-case/LinkRowsToTripUseCase';
import { UnlinkRowsFromTripUseCase } from '@finance/application/use-case/UnlinkRowsFromTripUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { ApplyDefaultTripShareUseCase } from '@travel/application/use-case/ApplyDefaultTripShareUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { GetTripBookingsUseCase } from '@travel/application/use-case/GetTripBookingsUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPhase, TripShareTargetKind } from '@travel/domain/enum';

export function toExpenseOutput(
  item: TripExpenseView,
  names: Map<string, string>,
): ExpensesApiType['items'][number] {
  const { outsideTotal, payerUserId, projected, ...rest } = item;

  return {
    ...rest,
    ...(outsideTotal ? { outsideTotal: true as const } : {}),
    ...(projected ? { projected: true as const } : {}),
    ...(payerUserId ? { payer: { id: payerUserId, name: names.get(payerUserId) ?? '' } } : {}),
  };
}

const SHAREABLE_KINDS: Partial<Record<TripGroupType, TripShareTargetKind>> = {
  [TripGroupType.INSTALLMENT_PLAN]: TripShareTargetKind.INSTALLMENT_PLAN,
  [TripGroupType.RECURRENCE]: TripShareTargetKind.RECURRENCE,
  [TripGroupType.SINGLE]: TripShareTargetKind.TRANSACTION,
  [TripGroupType.SPLIT]: TripShareTargetKind.SPLIT,
};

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

// Spec 144: the trip's expenses and the link writes. The API resolves who the caller is and which trip they read;
// every rule lives in the finance use cases.
@Injectable()
export class TripExpenseService {
  constructor(
    private readonly assertTripLinkableUseCase: AssertTripLinkableUseCase,
    private readonly findTripRowsUseCase: FindTripRowsUseCase,
    private readonly findTripLinkCandidatesUseCase: FindTripLinkCandidatesUseCase,
    private readonly linkRowsToTripUseCase: LinkRowsToTripUseCase,
    private readonly unlinkRowsFromTripUseCase: UnlinkRowsFromTripUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly tripBudgetService: TripBudgetService,
    private readonly getTripBookingsUseCase: GetTripBookingsUseCase,
    private readonly applyDefaultTripShareUseCase: ApplyDefaultTripShareUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
  ) {}

  async candidates(
    userId: string,
    id: string,
    query: {
      cursor?: string;
      from?: string;
      q?: string;
      source: 'ALL' | 'FAMILY' | 'PERSONAL';
      to?: string;
    },
  ): Promise<CandidatesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const trip = await this.assertTripLinkableUseCase.execute({ accessibleOwners, id });
    const result = await this.findTripLinkCandidatesUseCase.execute({
      ...query,
      accessibleOwners,
      actorUserId: userId,
      trip: tripRef(trip),
    });

    return {
      items: result.items.map((item) => ({
        currency: item.currency,
        date: item.date,
        description: item.description,
        ...(item.frequency ? { frequency: item.frequency } : {}),
        groupId: item.groupId,
        groupType: item.groupType,
        ...(item.installmentCount ? { installmentCount: item.installmentCount } : {}),
        ...(item.projected ? { projected: true as const } : {}),
        ...(item.sourceName ? { sourceName: item.sourceName } : {}),
        value: item.value,
      })),
      nextCursor: result.nextCursor,
    };
  }

  async expenses(
    userId: string,
    id: string,
    query: {
      bookingId?: string;
      budgetLineId?: string;
      cursor?: string;
      date?: string;
      estimated?: boolean;
      phase?: TripPhase;
      today?: string;
    },
  ): Promise<ExpensesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    // Spec 146 FR 18: a budget line (or Others) shows its own rows only.
    const categoryFilter = query.budgetLineId
      ? await this.tripBudgetService.expenseFilter(userId, id, query.budgetLineId)
      : {};
    const trip = await this.assertTripLinkableUseCase.execute({ accessibleOwners, id });
    const result = await this.findTripRowsUseCase.execute({
      ...categoryFilter,
      accessibleOwners,
      actorUserId: userId,
      bookingId: query.bookingId,
      cursor: query.cursor,
      date: query.date,
      estimatedOnly: query.estimated === true,
      phase: query.phase,
      // Spec 145 rule 21: the rates live in investment; ONE batched read, only when a row is in another currency.
      resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
      today: query.today ?? utcToday(),
      trip: tripRef(trip),
      wallet: await this.tripWalletValuationService.valuationOf(
        accessibleOwners,
        trip,
        query.today ?? utcToday(),
      ),
    });
    const names = new Map<string, string>();

    for (const traveler of trip.travelers) {
      if (traveler.userId) {
        names.set(traveler.userId, traveler.name);
      }
    }

    const referenced = new Set(result.items.flatMap((item) => item.bookingId ?? []));
    // Spec 151: one more read, only when an item pays a booking.
    const bookings =
      referenced.size > 0
        ? (
            await this.getTripBookingsUseCase.execute({
              accessibleOwners,
              id,
              today: query.today ?? utcToday(),
            })
          ).all.filter((booking) => referenced.has(booking.id))
        : [];

    return {
      approx: result.approx,
      count: result.count,
      items: result.items.map((item) => toExpenseOutput(item, names)),
      lookups: {
        bookings: bookings.map(({ id: bookingId, kind, title }) => ({
          id: bookingId,
          kind,
          title,
        })),
        categories: result.categories,
      },
      nextCursor: result.nextCursor,
      totals: result.totals,
    };
  }

  private async getAccessibleOwners(userId: string): Promise<(FinanceOwnerAccess & OwnerAccess)[]> {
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

  async link(
    userId: string,
    id: string,
    items: { groupId: string; groupType: TripGroupType }[],
  ): Promise<LinkedApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const trip = await this.assertTripLinkableUseCase.execute({
      accessibleOwners,
      id,
      write: true,
    });

    const linked = await this.linkRowsToTripUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      items,
      trip: tripRef(trip),
    });
    // Spec 159 FR 5: what was just linked gets the default share while the split is on (transfers are not shareable).
    const targets = items.flatMap((item) => {
      const kind = SHAREABLE_KINDS[item.groupType];

      return kind ? [{ id: item.groupId, kind }] : [];
    });

    await this.applyDefaultTripShareUseCase.execute({ targets, tripId: id });

    return linked;
  }

  async unlink(userId: string, id: string, rowId: string, scope?: TripUnlinkScope): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const trip = await this.assertTripLinkableUseCase.execute({
      accessibleOwners,
      id,
      write: true,
    });

    await this.unlinkRowsFromTripUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      rowId,
      scope,
      trip: tripRef(trip),
    });
  }
}
