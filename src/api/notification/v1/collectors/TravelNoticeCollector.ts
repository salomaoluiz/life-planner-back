import { Inject, Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { BookingPaymentsService } from '@api/travel/v1/booking-payments.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { addDaysToDate } from '@notification/domain/service/NotificationClock';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { CheckTripBudgetNoticesUseCase } from '@travel/application/use-case/CheckTripBudgetNoticesUseCase';
import { FindTripNoticeDataUseCase } from '@travel/application/use-case/FindTripNoticeDataUseCase';
import { GetStoredTripWeatherLinesUseCase } from '@travel/application/use-case/GetStoredTripWeatherLinesUseCase';
import { NoticeBooking, NoticeData, NoticeTrip } from '@travel/domain/entity/TripNoticeEntity';
import { TripBookingStatus, TripStatus } from '@travel/domain/enum';
import {
  summaryItemsOf,
  TripNoticeSummaryItem,
  tripPath,
} from '@travel/domain/service/TripNoticeItems';
import { LEFT_TO_PAY_WINDOW_DAYS } from '@travel/domain/service/TripPreparationNotices';
import { rainChanceLabel } from '@travel/domain/service/WeatherSummary';

// FR 16: the daily expenses notice waits for 20:00 local time.
const NO_EXPENSES_MINUTE = 20 * 60;
// A booking can be bought for the days before the trip, so the window starts earlier than the trip dates.
const WINDOW_BEFORE_DAYS = 2;
const WINDOW_AFTER_DAYS = 14;

// Where each urgent notice opens the trip (the app reads the query).
const TARGETS: Record<string, string> = {
  BUDGET: '?focus=budget',
  DAY: '?focus=today',
  EXPENSE: '?add=expense',
};

function toItem(item: TripNoticeSummaryItem): NotificationItemInput {
  return {
    dueDate: item.dueDate,
    module: 'TRAVEL',
    owner: item.owner,
    ownerId: item.ownerId,
    route: item.route,
    snapshot: {
      bookingId: item.bookingId,
      bookingKind: item.bookingKind,
      description: item.description,
      event: item.event,
      eventLocal: item.eventLocal,
      labels: item.labels,
      labelsLate: item.labelsLate,
      more: item.more,
      offsetKey: item.offsetKey,
      tripId: item.tripId,
      tripName: item.tripName,
    },
    sourceId: item.sourceId,
    state: item.state,
    type: item.type,
    userIds: item.userIds,
  };
}

// Spec 157 FR 13-18: the travel items of a page of users. The summary step gets the preparation, status and booking
// lines; the urgent step gets the two urgent types (day expenses, budget). One batched read of trips, bookings and
// checklist per request; the budget readers run once per trip (not per user).
@Injectable()
export class TravelNoticeCollector implements INoticeCollector {
  constructor(
    private readonly bookingPaymentsService: BookingPaymentsService,
    private readonly checkTripBudgetNoticesUseCase: CheckTripBudgetNoticesUseCase,
    private readonly findTripNoticeDataUseCase: FindTripNoticeDataUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly tripBudgetService: TripBudgetService,
    private readonly tripDayService: TripDayService,
    private readonly getStoredTripWeatherLinesUseCase: GetStoredTripWeatherLinesUseCase,
  ) {}

  private async accessibleOwners(userId: string) {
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

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    const userIds = request.userIds ?? [];

    if (userIds.length === 0) {
      return [];
    }

    const data = await this.findTripNoticeDataUseCase.execute({
      from: addDaysToDate(request.localDate, -WINDOW_BEFORE_DAYS),
      to: addDaysToDate(request.localDate, WINDOW_AFTER_DAYS),
      userIds,
    });

    if (data.trips.length === 0) {
      return [];
    }

    return request.mode === 'urgent' ? this.urgent(request, data) : this.summary(request, data);
  }

  // FR 14: the booking money is read once per trip with a traveler as the reader.
  private async leftToPay(
    trip: NoticeTrip,
    bookings: NoticeBooking[],
    today: string,
  ): Promise<Map<string, null | number>> {
    const limit = addDaysToDate(today, LEFT_TO_PAY_WINDOW_DAYS);
    const candidates = bookings.filter(
      (booking) =>
        booking.status === TripBookingStatus.CONFIRMED &&
        !booking.payAtProperty &&
        booking.totalAmount !== null &&
        booking.startDate >= today &&
        booking.startDate <= limit,
    );
    const reader = trip.travelers.find((traveler) => !traveler.muted);
    const result = new Map<string, null | number>();

    if (candidates.length === 0 || !reader) {
      return result;
    }

    const { payments } = await this.bookingPaymentsService.compute(
      reader.userId,
      await this.accessibleOwners(reader.userId),
      trip,
      candidates,
      today,
    );

    for (const booking of candidates) {
      const summary = payments.get(booking.id)?.summary;

      result.set(
        booking.id,
        summary ? (this.bookingPaymentsService.leftToPayOf(booking, summary) ?? null) : null,
      );
    }

    return result;
  }

  private async summary(
    request: CollectRequest,
    data: NoticeData,
  ): Promise<NotificationItemInput[]> {
    const items: NotificationItemInput[] = [];
    // Spec 158 FR 27: the eve of the start date gains one weather sentence, from the STORED forecast of the first city
    // (no provider call here). Without a stored forecast the eve says nothing, as before.
    const eve = data.trips.filter(
      (trip) =>
        trip.status === TripStatus.PLANNING &&
        trip.startDate === addDaysToDate(request.localDate, 1) &&
        trip.travelers.some((traveler) => !traveler.muted),
    );
    const weather =
      eve.length > 0
        ? await this.getStoredTripWeatherLinesUseCase.execute({ now: new Date(), trips: eve })
        : new Map<string, never>();

    for (const trip of eve) {
      const startDay = weather.get(trip.id)?.startDay;

      if (startDay) {
        items.push({
          dueDate: request.localDate,
          module: 'TRAVEL',
          owner: trip.owner,
          ownerId: trip.ownerId,
          route: tripPath(trip.id),
          snapshot: {
            description: trip.name,
            event: 'EVE',
            tripId: trip.id,
            tripName: trip.name,
            weather: {
              city: startDay.city,
              max: startDay.max,
              min: startDay.min,
              rain: rainChanceLabel(startDay.rainChance),
            },
          },
          sourceId: `${trip.id}:EVE`,
          state: 'DUE_TODAY',
          type: 'TRAVEL_STATUS',
          userIds: trip.travelers.filter((traveler) => !traveler.muted).map((t) => t.userId),
        });
      }
    }

    for (const trip of data.trips) {
      const bookings = data.bookings.filter((booking) => booking.tripId === trip.id);

      items.push(
        ...summaryItemsOf({
          bookings,
          checklist: data.checklist.filter((item) => item.tripId === trip.id),
          leftToPay: await this.leftToPay(trip, bookings, request.localDate),
          today: request.localDate,
          trip,
        }).map(toItem),
      );
    }

    return items;
  }

  private async urgent(
    request: CollectRequest,
    data: NoticeData,
  ): Promise<NotificationItemInput[]> {
    const today = request.localDate;
    const items: NotificationItemInput[] = [];
    const observed: {
      state: 'NONE' | 'OK' | 'OVER' | 'WARNING';
      tripId: string;
      userIds: string[];
    }[] = [];

    for (const trip of data.trips) {
      const recipients = trip.travelers.filter((traveler) => !traveler.muted);
      const reader = recipients[0];

      if (!reader) {
        continue;
      }

      try {
        const base = { owner: trip.owner, ownerId: trip.ownerId };
        const tripName = trip.name;

        if (
          trip.status === TripStatus.IN_PROGRESS &&
          trip.startDate <= today &&
          today <= trip.endDate
        ) {
          const day = await this.tripDayService.get(reader.userId, trip.id, {
            summary: false,
            today,
          });

          if (day.available) {
            if (day.state === 'OVER') {
              items.push(
                this.urgentItem(
                  base,
                  trip,
                  'TRAVEL_BUDGET',
                  `${trip.id}:DAY`,
                  'DAY',
                  today,
                  recipients.map((t) => t.userId),
                  tripName,
                ),
              );
            }

            const late = recipients.filter(
              (traveler) =>
                !traveler.travelModeOff &&
                (request.localMinutes?.[traveler.userId] ?? 0) >= NO_EXPENSES_MINUTE,
            );

            if (today < trip.endDate && late.length > 0 && (day.today?.count ?? 0) === 0) {
              items.push(
                this.urgentItem(
                  base,
                  trip,
                  'TRAVEL_DAY_EXPENSES',
                  trip.id,
                  undefined,
                  today,
                  late.map((t) => t.userId),
                  tripName,
                ),
              );
            }
          }
        }

        const budget = await this.tripBudgetService.get(reader.userId, trip.id, today);

        observed.push({
          state: budget.budget?.total.state ?? 'NONE',
          tripId: trip.id,
          userIds: recipients.map((traveler) => traveler.userId),
        });
      } catch (error) {
        this.logger.log(LogLevel.ERROR, 'Travel budget notice failed for a trip', {
          error: error instanceof Error ? error.message : 'unknown',
          module: 'TravelNoticeCollector',
        });
      }
    }

    const crossings = await this.checkTripBudgetNoticesUseCase.execute({ observed });

    for (const crossing of crossings) {
      const trip = data.trips.find((candidate) => candidate.id === crossing.tripId);

      if (trip) {
        items.push(
          this.urgentItem(
            { owner: trip.owner, ownerId: trip.ownerId },
            trip,
            'TRAVEL_BUDGET',
            `${trip.id}:${crossing.level}`,
            crossing.level,
            today,
            [crossing.userId],
            trip.name,
          ),
        );
      }
    }

    return items;
  }

  private urgentItem(
    owner: { owner: OwnerType; ownerId: string },
    trip: NoticeTrip,
    type: 'TRAVEL_BUDGET' | 'TRAVEL_DAY_EXPENSES',
    sourceId: string,
    offsetKey: string | undefined,
    today: string,
    userIds: string[],
    tripName: string,
  ): NotificationItemInput {
    const target =
      TARGETS[type === 'TRAVEL_DAY_EXPENSES' ? 'EXPENSE' : (offsetKey ?? 'BUDGET')] ??
      TARGETS.BUDGET;

    return {
      dueDate: today,
      module: 'TRAVEL',
      owner: owner.owner,
      ownerId: owner.ownerId,
      route: `${tripPath(trip.id)}${target}`,
      snapshot: { description: tripName, offsetKey, tripId: trip.id, tripName },
      sourceId,
      state: 'DUE_TODAY',
      type,
      userIds,
    };
  }
}
