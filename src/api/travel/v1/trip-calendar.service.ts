import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { CalendarFeedApiType, CalendarFeedStateApiType } from '@api/travel/v1/dto/calendar.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { formatCalendarToken } from '@shared/infra/calendar-token';
import { ICalendarTokenSigner } from '@shared/infra/calendar-token/types';
import { EnvService } from '@shared/infra/env/env.service';
import { serializeCalendar } from '@shared/infra/ical';
import { sha256Hex } from '@shared/infra/storage/detectFileType';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { BuildBookingCalendarUseCase } from '@travel/application/use-case/BuildBookingCalendarUseCase';
import { BuildTripCalendarUseCase } from '@travel/application/use-case/BuildTripCalendarUseCase';
import { CreateTripCalendarFeedUseCase } from '@travel/application/use-case/CreateTripCalendarFeedUseCase';
import { DeleteTripCalendarFeedUseCase } from '@travel/application/use-case/DeleteTripCalendarFeedUseCase';
import { GetTripCalendarFeedUseCase } from '@travel/application/use-case/GetTripCalendarFeedUseCase';
import { RecordTripCalendarFetchUseCase } from '@travel/application/use-case/RecordTripCalendarFetchUseCase';
import { ResolveTripCalendarFeedUseCase } from '@travel/application/use-case/ResolveTripCalendarFeedUseCase';
import { RotateTripCalendarFeedUseCase } from '@travel/application/use-case/RotateTripCalendarFeedUseCase';
import { UpdateTripCalendarFeedUseCase } from '@travel/application/use-case/UpdateTripCalendarFeedUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { isPlannedTrip } from '@travel/domain/entity/TripEntity';
import { CalendarEvent } from '@travel/domain/service/TripCalendarEvents';
import { CalendarLocale } from '@travel/domain/service/TripCalendarLabels';

const HOUR_MS = 3_600_000;

export interface CalendarFile {
  body: string;
  filename: string;
}
export type PublicFeedResult =
  | { etag: string; file: CalendarFile; kind: 'ok' }
  | { etag: string; kind: 'notModified' }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'notFound' };

// "Lisboa e Porto" -> "lisboa-e-porto".
export function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return slug || fallback;
}

// Spec 153: calendar links and .ics files. The API resolves the caller, reads through the use cases and serializes.
@Injectable()
export class TripCalendarService {
  // Per link: the instants of the reads of the last hour (in memory, per instance).
  private readonly reads = new Map<string, number[]>();

  constructor(
    private readonly getTripCalendarFeedUseCase: GetTripCalendarFeedUseCase,
    private readonly createTripCalendarFeedUseCase: CreateTripCalendarFeedUseCase,
    private readonly updateTripCalendarFeedUseCase: UpdateTripCalendarFeedUseCase,
    private readonly rotateTripCalendarFeedUseCase: RotateTripCalendarFeedUseCase,
    private readonly deleteTripCalendarFeedUseCase: DeleteTripCalendarFeedUseCase,
    private readonly resolveTripCalendarFeedUseCase: ResolveTripCalendarFeedUseCase,
    private readonly recordTripCalendarFetchUseCase: RecordTripCalendarFetchUseCase,
    private readonly buildTripCalendarUseCase: BuildTripCalendarUseCase,
    private readonly buildBookingCalendarUseCase: BuildBookingCalendarUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    @Inject('ICalendarTokenSigner') private readonly signer: ICalendarTokenSigner,
    private readonly env: EnvService,
  ) {}

  async bookingFile(
    userId: string,
    bookingId: string,
    locale: CalendarLocale,
  ): Promise<CalendarFile> {
    const { booking, events } = await this.buildBookingCalendarUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      bookingId,
      locale,
    });

    return {
      body: serializeCalendar({ events, props: { name: `${booking.title} · Life Planner` } }),
      filename: `${slugify(booking.title, 'booking')}.ics`,
    };
  }

  async create(
    userId: string,
    tripId: string,
    body: { includeItinerary?: boolean; includeTrip?: boolean; locale?: CalendarLocale },
  ): Promise<{ feed: CalendarFeedApiType }> {
    const feed = await this.createTripCalendarFeedUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return { feed: this.toFeed(feed) };
  }

  async download(
    userId: string,
    tripId: string,
    options: { includeItinerary: boolean; includeTrip: boolean; locale: CalendarLocale },
  ): Promise<CalendarFile> {
    const built = await this.buildTripCalendarUseCase.execute({
      ...options,
      accessibleOwners: await this.getAccessibleOwners(userId),
      maxEvents: this.env.travelCalendarFeedMaxEvents,
      tripId,
    });
    const trip = requirePlanned(built.trip);

    return this.toFile(trip.name, built.events, new Date());
  }

  async get(userId: string, tripId: string): Promise<CalendarFeedStateApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { feed } = await this.getTripCalendarFeedUseCase.execute({
      accessibleOwners,
      tripId,
      userId,
    });
    const { events } = await this.buildTripCalendarUseCase.execute({
      accessibleOwners,
      includeItinerary: feed?.includeItinerary ?? true,
      includeTrip: feed?.includeTrip ?? true,
      locale: feed?.locale ?? 'pt-BR',
      maxEvents: this.env.travelCalendarFeedMaxEvents,
      tripId,
    });

    return {
      eventCount: events.length,
      feed: feed ? this.toFeed(feed) : null,
      subscribeTargets: { google: this.env.travelCalendarGoogleSubscribeEnabled },
    };
  }

  // FR 11, 12: any failure is a 404 (never says why); the caller turns the result into the response.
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

  async publicFeed(
    token: string,
    ifNoneMatch: string | undefined,
    now: Date = new Date(),
  ): Promise<PublicFeedResult> {
    try {
      const feed = await this.resolveTripCalendarFeedUseCase.execute({ token });
      const retryAfter = this.rateLimit(feed.id, now);

      if (retryAfter !== null) {
        return { kind: 'limited', retryAfter };
      }

      const { events, trip } = await this.buildTripCalendarUseCase.execute({
        accessibleOwners: await this.getAccessibleOwners(feed.userId),
        includeItinerary: feed.includeItinerary,
        includeTrip: feed.includeTrip,
        locale: feed.locale,
        maxEvents: this.env.travelCalendarFeedMaxEvents,
        tripId: feed.tripId,
      });
      // Spec 164 FR 22: a link kept from a trip sent back to an idea answers the 153 empty 404.
      if (!isPlannedTrip(trip)) {
        return { kind: 'notFound' };
      }
      // The stamp changes at every read, so the ETag hashes the file with a fixed one.
      const etag = `"${sha256Hex(Buffer.from(this.toFile(trip.name, events, new Date(0)).body))}"`;

      await this.recordTripCalendarFetchUseCase.execute({ feedId: feed.id, now });

      return ifNoneMatch === etag
        ? { etag, kind: 'notModified' }
        : { etag, file: this.toFile(trip.name, events, now), kind: 'ok' };
    } catch (error) {
      if (error instanceof NotFoundException) {
        return { kind: 'notFound' };
      }

      throw error;
    }
  }

  async remove(userId: string, tripId: string): Promise<void> {
    await this.deleteTripCalendarFeedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });
  }

  async rotate(userId: string, tripId: string): Promise<{ feed: CalendarFeedApiType }> {
    const feed = await this.rotateTripCalendarFeedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return { feed: this.toFeed(feed) };
  }

  async update(
    userId: string,
    tripId: string,
    body: { includeItinerary?: boolean; includeTrip?: boolean; locale?: CalendarLocale },
  ): Promise<{ feed: CalendarFeedApiType }> {
    const feed = await this.updateTripCalendarFeedUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return { feed: this.toFeed(feed) };
  }

  // Seconds to wait when the link already had `TRAVEL_CALENDAR_FEED_RATE_PER_HOUR` reads in the last hour.
  private rateLimit(feedId: string, now: Date): null | number {
    const since = now.getTime() - HOUR_MS;
    const recent = (this.reads.get(feedId) ?? []).filter((instant) => instant > since);

    if (recent.length >= this.env.travelCalendarFeedRatePerHour) {
      this.reads.set(feedId, recent);

      return Math.max(1, Math.ceil((recent[0] + HOUR_MS - now.getTime()) / 1000));
    }

    this.reads.set(feedId, [...recent, now.getTime()]);

    return null;
  }

  private toFeed(feed: TripCalendarFeedEntity): CalendarFeedApiType {
    const token = formatCalendarToken(feed.id, this.signer.sign(feed.id, feed.version));

    return {
      createdAt: feed.createdAt.toISOString(),
      id: feed.id,
      includeItinerary: feed.includeItinerary,
      includeTrip: feed.includeTrip,
      lastFetchedAt: feed.lastFetchedAt?.toISOString() ?? null,
      locale: feed.locale,
      path: `/api/v1/travel/calendar/${token}.ics`,
      rotatedAt: feed.rotatedAt?.toISOString() ?? null,
    };
  }

  private toFile(tripName: string, events: CalendarEvent[], now: Date): CalendarFile {
    return {
      body: serializeCalendar({ events, props: { name: `${tripName} · Life Planner` } }, now),
      filename: `${slugify(tripName, 'trip')}.ics`,
    };
  }
}
