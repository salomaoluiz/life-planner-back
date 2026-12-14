import { Injectable } from '@nestjs/common';

import {
  INotificationReminderSource,
  ReminderInput,
  ReminderUser,
} from '@api/notification/v1/collectors/types';
import {
  addDaysToDate,
  anticipatedFireAt,
  localMoment,
  localToInstant,
} from '@notification/domain/service/NotificationClock';
import { FindTripNoticeDataUseCase } from '@travel/application/use-case/FindTripNoticeDataUseCase';
import { FindTripReminderUsersUseCase } from '@travel/application/use-case/FindTripReminderUsersUseCase';
import {
  reminderCandidatesOf,
  TripReminderCandidate,
} from '@travel/domain/service/TripNoticeItems';

const MINUTE_MS = 60_000;
// Bookings of the next days are enough: the longest lead time is 24 hours.
const WINDOW_BEFORE_DAYS = 2;
const WINDOW_AFTER_DAYS = 3;

// Spec 157 FR 5-10: the timed booking reminders of the users the tick loaded. Pure planning (`TripReminderPlan`,
// `NotificationClock`) over ONE batched read; nothing is stored in advance.
@Injectable()
export class TravelReminderSource implements INotificationReminderSource {
  constructor(
    private readonly findTripNoticeDataUseCase: FindTripNoticeDataUseCase,
    private readonly findTripReminderUsersUseCase: FindTripReminderUsersUseCase,
  ) {}

  async candidateUserIds(now: Date): Promise<string[]> {
    const today = now.toISOString().slice(0, 10);

    return this.findTripReminderUsersUseCase.execute({
      from: addDaysToDate(today, -WINDOW_BEFORE_DAYS),
      to: addDaysToDate(today, WINDOW_AFTER_DAYS),
    });
  }

  async remind(users: ReminderUser[], now: Date): Promise<ReminderInput[]> {
    if (users.length === 0) {
      return [];
    }

    const today = now.toISOString().slice(0, 10);
    const data = await this.findTripNoticeDataUseCase.execute({
      from: addDaysToDate(today, -WINDOW_BEFORE_DAYS),
      to: addDaysToDate(today, WINDOW_AFTER_DAYS),
      userIds: users.map((user) => user.userId),
    });
    const byUser = new Map(users.map((user) => [user.userId, user]));
    const result: ReminderInput[] = [];

    for (const trip of data.trips) {
      const candidates = reminderCandidatesOf(
        trip,
        data.bookings.filter((booking) => booking.tripId === trip.id),
      );

      for (const candidate of candidates) {
        for (const userId of candidate.userIds) {
          const user = byUser.get(userId);
          const input = user ? this.plan(candidate, user) : null;

          if (input) {
            result.push(input);
          }
        }
      }
    }

    return result;
  }

  // FR 8, 10: the event time is read in the user's time zone; a fire instant inside the quiet hours moves to 5 minutes
  // before the window, and the 24 hour flight reminder is dropped instead.
  private plan(candidate: TripReminderCandidate, user: ReminderUser): null | ReminderInput {
    const eventAt = localToInstant(candidate.date, candidate.time, user.timeZone);
    const nominal = new Date(eventAt.getTime() - candidate.offsetMinutes * MINUTE_MS);
    const moved = anticipatedFireAt(nominal, user);

    if (moved.anticipated && candidate.offsetKey === 'FLIGHT_24H') {
      return null;
    }

    const { date } = localMoment(eventAt, user.timeZone);

    return {
      anticipated: moved.anticipated,
      fireAt: moved.at,
      item: {
        dueDate: date,
        module: 'TRAVEL',
        owner: candidate.owner,
        ownerId: candidate.ownerId,
        route: candidate.route,
        snapshot: {
          anticipated: moved.anticipated || undefined,
          bookingId: candidate.bookingId,
          bookingKind: candidate.bookingKind,
          code: candidate.code ?? undefined,
          description: candidate.title,
          event: candidate.event,
          eventAt: eventAt.toISOString(),
          eventLocal: `${candidate.date}T${candidate.time}`,
          location: candidate.place || undefined,
          offsetKey: candidate.offsetKey,
          tripId: candidate.tripId,
          tripName: candidate.tripName,
        },
        sourceId: `${candidate.bookingId}:${candidate.event}:${candidate.offsetKey}:${candidate.time}`,
        state: 'DUE_TODAY',
        type: 'TRAVEL_BOOKING',
        userIds: [user.userId],
      },
      userId: user.userId,
    };
  }
}
