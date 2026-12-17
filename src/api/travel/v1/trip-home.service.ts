import { Injectable } from '@nestjs/common';

import { HomeApiType, HomeCardApiType } from '@api/travel/v1/dto/trip-home.dto';
import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { PlaceService } from '@api/travel/v1/place.service';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { TripCurrencyService } from '@api/travel/v1/trip-currency.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { FindHomeTripsUseCase } from '@travel/application/use-case/FindHomeTripsUseCase';
import { GetHomeChecklistCountsUseCase } from '@travel/application/use-case/GetHomeChecklistCountsUseCase';
import {
  GetStoredTripWeatherLinesUseCase,
  StoredWeatherLine,
} from '@travel/application/use-case/GetStoredTripWeatherLinesUseCase';
import { SetHomeDismissalUseCase } from '@travel/application/use-case/SetHomeDismissalUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { HomeChecklistCounts } from '@travel/domain/entity/TripChecklistItemEntity';
import { isPlannedTrip, TripView } from '@travel/domain/entity/TripEntity';
import { buildHomeLines } from '@travel/domain/service/TripHomeLines';
import { daysBetween, HomeMoment } from '@travel/domain/service/TripHomeMoment';

type HomeSavings = { percentBp: number; perMonth: number; state: 'BEHIND' | 'ON_TRACK' };

const ITEMS_TODAY = 3;
const HOME_WEATHER_DAYS = 16;
type HomeCurrency = { currency: string; left: number; todayRate: null | string };
const EMPTY_CHECKLIST: HomeChecklistCounts = { done: 0, late: 0, nextDue: null, total: 0 };

// Spec 154: the API aggregates the numbers the trip screens already compute (day, itinerary, bookings, places,
// budget, expenses), so the card never disagrees with them. The moment rules live in the travel domain.
@Injectable()
export class TripHomeService {
  constructor(
    private readonly findHomeTripsUseCase: FindHomeTripsUseCase,
    private readonly setHomeDismissalUseCase: SetHomeDismissalUseCase,
    private readonly getHomeChecklistCountsUseCase: GetHomeChecklistCountsUseCase,
    private readonly tripDayService: TripDayService,
    private readonly itineraryService: ItineraryService,
    private readonly tripBookingService: TripBookingService,
    private readonly placeService: PlaceService,
    private readonly tripBudgetService: TripBudgetService,
    private readonly findTripRowsUseCase: FindTripRowsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getStoredTripWeatherLinesUseCase: GetStoredTripWeatherLinesUseCase,
    private readonly tripSettlementService: TripSettlementService,
    private readonly tripSavingsGoalService: TripSavingsGoalService,
    private readonly tripWalletValuationService: TripWalletValuationService,
    private readonly tripCurrencyService: TripCurrencyService,
    private readonly tripClosingService: TripClosingService,
  ) {}

  private async after(
    userId: string,
    accessibleOwners: OwnerAccess[],
    trip: TripView,
    today: string,
  ): Promise<NonNullable<HomeCardApiType['after']>> {
    const planned = requirePlanned(trip);
    const [rows, budget, bookings, settlementLines, pendingTotal] = await Promise.all([
      this.findTripRowsUseCase.execute({
        accessibleOwners,
        actorUserId: userId,
        resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
        today,
        trip: {
          endDate: planned.endDate,
          id: trip.id,
          owner: trip.owner,
          ownerId: trip.ownerId,
          startDate: planned.startDate,
        },
        wallet: await this.tripWalletValuationService.valuationOf(accessibleOwners, trip, today),
      }),
      this.tripBudgetService.get(userId, trip.id, today),
      this.tripBookingService.list(userId, trip.id, { summary: true, today }),
      this.tripSettlementService.homeLines(accessibleOwners, trip.id),
      this.tripClosingService.pendingTotal(userId, accessibleOwners, trip.id, today),
    ]);
    const lines = [
      ...(pendingTotal ? [{ kind: 'CLOSING' as const, pendingTotal }] : []),
      ...settlementLines,
    ];

    return {
      approxMissing: rows.approx.approxMissing,
      bookingsLeftToPay: bookings.totals.leftToPayBrl,
      budget: budget.budget
        ? { total: budget.budget.total.amount, usedBp: budget.budget.total.usedBp ?? 0 }
        : null,
      daysSinceEnd: Math.max(0, daysBetween(planned.endDate, today)),
      estimatedCount: rows.approx.estimatedCount,
      lines,
      totalApproxBrl: rows.approx.approxBrl,
    };
  }

  private async before(
    userId: string,
    trip: TripView,
    today: string,
    checklist: HomeChecklistCounts,
    weather: StoredWeatherLine['line'],
    savings: HomeSavings | null,
    currency: HomeCurrency | null,
  ): Promise<NonNullable<HomeCardApiType['before']>> {
    const planned = requirePlanned(trip);
    const [bookings, budget, itinerary, places] = await Promise.all([
      this.tripBookingService.list(userId, trip.id, { summary: true, today }),
      this.tripBudgetService.get(userId, trip.id, today),
      this.itineraryService.getItinerary(userId, trip.id, true, today),
      this.placeService.listPlaces(userId, trip.id, true, today),
    ]);

    return {
      daysToStart: Math.max(0, daysBetween(today, planned.startDate)),
      lines: buildHomeLines({
        budget: budget.budget
          ? { total: budget.budget.total.amount, usedBp: budget.budget.total.usedBp ?? 0 }
          : null,
        checklist,
        currency,
        leftToPay: bookings.totals.leftToPayBrl,
        mustCount: places.counts.must,
        placesCount: places.counts.total,
        plannedDays: itinerary.counts.planned,
        savings,
        toBook: bookings.totals.toBook,
        totalDays: itinerary.counts.days,
        weather,
      }),
      started: planned.startDate <= today,
    };
  }

  async dismiss(userId: string, id: string, dismissed: boolean): Promise<void> {
    await this.setHomeDismissalUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      dismissed,
      id,
      userId,
    });
  }

  private async during(
    userId: string,
    trip: TripView,
    today: string,
  ): Promise<NonNullable<HomeCardApiType['during']>> {
    const planned = requirePlanned(trip);
    const [day, itinerary] = await Promise.all([
      this.tripDayService.get(userId, trip.id, { summary: true, today }),
      this.itineraryService.getItinerary(userId, trip.id, true, today),
    ]);
    const todayDay = itinerary.preview?.find((entry) => entry.date === today);
    const items = todayDay?.items ?? [];

    return {
      cityDestinationId: todayDay?.destinationId ?? trip.destinations[0].id,
      day,
      dayNumber: day.dayNumber ?? daysBetween(planned.startDate, today) + 1,
      itinerary: {
        items: items.slice(0, ITEMS_TODAY),
        moreCount: Math.max(0, items.length - ITEMS_TODAY),
        ...(itinerary.nextBooking ? { nextBooking: itinerary.nextBooking } : {}),
        ...(itinerary.tomorrowFirst ? { tomorrowFirst: itinerary.tomorrowFirst } : {}),
      },
      lookups: { bookings: itinerary.lookups.bookings, places: itinerary.lookups.places },
      totalDays: daysBetween(planned.startDate, planned.endDate) + 1,
    };
  }

  async get(userId: string, query: { ownerIds?: string[]; today: string }): Promise<HomeApiType> {
    const { today } = query;
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const found = await this.findHomeTripsUseCase.execute({
      accessibleOwners,
      ownerIds: query.ownerIds,
      today,
      userId,
    });
    // Spec 155 FR 23: the checklist counts of every BEFORE trip in ONE grouped read.
    const beforeIds = found.cards
      .filter((card) => card.moment === HomeMoment.BEFORE)
      .map((card) => card.trip.id);
    const checklist =
      beforeIds.length > 0
        ? await this.getHomeChecklistCountsUseCase.execute({ today, tripIds: beforeIds })
        : new Map<string, HomeChecklistCounts>();
    // Spec 158 FR 24: the stored forecast (no provider call) of the BEFORE trips that start within 16 days, ONE read.
    const weatherTrips = found.cards
      .filter((card) => card.moment === HomeMoment.BEFORE && isPlannedTrip(card.trip))
      .filter(
        (card) =>
          (card.trip.startDate as string) > today &&
          daysBetween(today, card.trip.startDate as string) <= HOME_WEATHER_DAYS,
      )
      .map(({ trip }) => ({
        destinations: trip.destinations,
        endDate: trip.endDate as string,
        id: trip.id,
        startDate: trip.startDate as string,
      }));
    const weather =
      weatherTrips.length > 0
        ? await this.getStoredTripWeatherLinesUseCase.execute({
            now: new Date(),
            trips: weatherTrips,
          })
        : new Map<string, StoredWeatherLine>();
    // Spec 161 FR 22: the savings line of the BEFORE trips, the goals read in ONE batch.
    const savings =
      beforeIds.length > 0
        ? await this.tripSavingsGoalService.homeLines(
            accessibleOwners,
            found.cards.filter((card) => card.moment === HomeMoment.BEFORE).map(({ trip }) => trip),
            today,
          )
        : new Map<string, HomeSavings>();
    // Spec 162 FR 27: the buy-currency line of the BEFORE trips with a plan.
    const currency =
      beforeIds.length > 0
        ? await this.tripCurrencyService.homeLines(
            accessibleOwners,
            found.cards.filter((card) => card.moment === HomeMoment.BEFORE).map(({ trip }) => trip),
            today,
          )
        : new Map<string, HomeCurrency>();
    const cards = await Promise.all(
      found.cards.map(async ({ moment, trip }): Promise<HomeCardApiType> => {
        const base = { moment, trip: toHomeTrip(trip) };

        if (moment === HomeMoment.DURING) {
          return { ...base, during: await this.during(userId, trip, today) };
        }
        if (moment === HomeMoment.BEFORE) {
          return {
            ...base,
            before: await this.before(
              userId,
              trip,
              today,
              checklist.get(trip.id) ?? EMPTY_CHECKLIST,
              weather.get(trip.id)?.line ?? null,
              savings.get(trip.id) ?? null,
              currency.get(trip.id) ?? null,
            ),
          };
        }

        return {
          ...base,
          after: await this.after(userId, accessibleOwners, trip, today),
        };
      }),
    );

    return { cards, moreCount: found.moreCount, placement: found.placement };
  }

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
}

function toHomeTrip(trip: TripView): HomeCardApiType['trip'] {
  const planned = requirePlanned(trip);

  return {
    canWrite: !trip.readOnly,
    color: trip.color,
    ...(trip.currency ? { currency: trip.currency } : {}),
    // The card needs the names only: the weather city of a destination (spec 158) is not part of the Home payload.
    destinations: trip.destinations.map((destination) => ({
      countryCode: destination.countryCode,
      id: destination.id,
      name: destination.name,
    })),
    endDate: planned.endDate,
    icon: trip.icon,
    id: trip.id,
    name: trip.name,
    startDate: planned.startDate,
    status: trip.status,
  };
}
