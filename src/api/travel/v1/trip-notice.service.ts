import { Injectable } from '@nestjs/common';

import { TripNoticesApiType } from '@api/travel/v1/dto/trip-notice.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { NOTIFICATION_TYPE_GROUPS } from '@notification/domain/enum';
import {
  anticipatedFireAt,
  localMoment,
  localToInstant,
  timeOfMinute,
} from '@notification/domain/service/NotificationClock';
import { reminderText } from '@notification/domain/service/TravelNoticeCopy';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { GetTripNoticeSettingsUseCase } from '@travel/application/use-case/GetTripNoticeSettingsUseCase';
import { SetTripNoticesMutedUseCase } from '@travel/application/use-case/SetTripNoticesMutedUseCase';
import { reminderCandidatesOf } from '@travel/domain/service/TripNoticeItems';

const UPCOMING_LIMIT = 20;
const UPCOMING_DAYS = 30;
const MINUTE_MS = 60_000;

function localLabel(at: Date, timeZone: string): string {
  const { date, minute } = localMoment(at, timeZone);

  return `${date}T${timeOfMinute(minute)}`;
}

// Spec 157 FR 21, section 7: the mute of the requester and the next timed reminders of the trip, planned with the SAME pure
// rules and clock as the tick job (nothing is stored in advance).
@Injectable()
export class TripNoticeService {
  constructor(
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly getTripNoticeSettingsUseCase: GetTripNoticeSettingsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly setTripNoticesMutedUseCase: SetTripNoticesMutedUseCase,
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

  async get(userId: string, id: string, now = new Date()): Promise<TripNoticesApiType> {
    const settings = await this.getTripNoticeSettingsUseCase.execute({
      accessibleOwners: await this.accessibleOwners(userId),
      id,
      userId,
    });
    const { disabledFamilyIds, preferences } = await this.getNotificationPreferencesUseCase.execute(
      {
        userId,
      },
    );
    const types = Object.fromEntries(
      NOTIFICATION_TYPE_GROUPS.TRAVEL.map((type) => [
        type,
        !preferences.disabledTypes.includes(type),
      ]),
    ) as TripNoticesApiType['types'];
    const off =
      settings.muted ||
      !types.TRAVEL_BOOKING ||
      settings.trip.status === 'CANCELLED' ||
      (settings.trip.owner === OwnerType.FAMILY &&
        disabledFamilyIds.includes(settings.trip.ownerId));

    return {
      muted: settings.muted,
      timeZone: preferences.timeZone,
      types,
      upcoming: off ? [] : this.upcoming(userId, settings, preferences, now),
    };
  }

  async set(
    userId: string,
    id: string,
    muted: boolean,
    now = new Date(),
  ): Promise<TripNoticesApiType> {
    await this.setTripNoticesMutedUseCase.execute({
      accessibleOwners: await this.accessibleOwners(userId),
      id,
      muted,
      userId,
    });

    return this.get(userId, id, now);
  }

  private upcoming(
    userId: string,
    settings: Awaited<ReturnType<GetTripNoticeSettingsUseCase['execute']>>,
    preferences: NotificationPreferences,
    now: Date,
  ): TripNoticesApiType['upcoming'] {
    const horizon = now.getTime() + UPCOMING_DAYS * 24 * 60 * MINUTE_MS;

    return reminderCandidatesOf(settings.trip, settings.bookings)
      .filter((candidate) => candidate.userIds.includes(userId))
      .flatMap((candidate) => {
        const eventAt = localToInstant(candidate.date, candidate.time, preferences.timeZone);
        const nominal = new Date(eventAt.getTime() - candidate.offsetMinutes * MINUTE_MS);
        const moved = anticipatedFireAt(nominal, preferences);

        if (
          (moved.anticipated && candidate.offsetKey === 'FLIGHT_24H') ||
          eventAt.getTime() <= now.getTime() ||
          moved.at.getTime() > horizon
        ) {
          return [];
        }

        const eventLocal = `${candidate.date}T${candidate.time}`;
        const text = reminderText(
          {
            dueDate: candidate.date,
            module: 'TRAVEL',
            owner: candidate.owner,
            ownerId: candidate.ownerId,
            route: candidate.route,
            snapshot: {
              anticipated: moved.anticipated || undefined,
              bookingKind: candidate.bookingKind,
              description: candidate.title,
              event: candidate.event,
              eventLocal,
              location: candidate.place || undefined,
              offsetKey: candidate.offsetKey,
            },
            sourceId: candidate.bookingId,
            state: 'DUE_TODAY',
            type: 'TRAVEL_BOOKING',
          },
          preferences.locale,
          localMoment(moved.at, preferences.timeZone).date,
        );

        return [
          {
            at: moved.at,
            item: {
              anticipated: moved.anticipated,
              bookingId: candidate.bookingId,
              event: candidate.event,
              eventLocal,
              fireAtLocal: localLabel(moved.at, preferences.timeZone),
              kind: 'REMINDER' as const,
              offsetKey: candidate.offsetKey,
              subtitle: moved.anticipated ? text.body : candidate.place,
              title: text.title,
            },
          },
        ];
      })
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, UPCOMING_LIMIT)
      .map((entry) => entry.item);
  }
}
