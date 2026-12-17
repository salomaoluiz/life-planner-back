import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  GetTripNoticeSettingsInput,
  GetTripNoticeSettingsSchema,
} from '@travel/application/dto/Notice';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { NoticeBooking, NoticeTrip } from '@travel/domain/entity/TripNoticeEntity';
import { TripStatus, TripTravelerKind } from '@travel/domain/enum';
import { ITripNoticeRepository, ITripRepository } from '@travel/domain/repository';

export interface TripNoticeSettings {
  bookings: NoticeBooking[];
  muted: boolean;
  readOnly: boolean;
  trip: NoticeTrip;
}

// Spec 157 FR 21 and section 7: 404 when the caller is not a MEMBER traveler of a readable trip. The bookings come with
// it so the API can plan the next timed reminders with the same pure rules the job uses.
export class GetTripNoticeSettingsUseCase implements UseCaseWithParams<
  GetTripNoticeSettingsInput,
  TripNoticeSettings
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository,
  ) {}

  async execute(params: GetTripNoticeSettingsInput): Promise<TripNoticeSettings> {
    const input = validate(GetTripNoticeSettingsSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const muted = await this.notices.isMuted(trip.id, input.userId);

    if (muted === null) {
      throw new NotFoundException();
    }

    const data = await this.notices.findData([input.userId], trip.startDate, trip.endDate);
    const noticeTrip = data.trips.find((item) => item.id === trip.id) ?? {
      destinations: trip.destinations,
      endDate: trip.endDate,
      id: trip.id,
      name: trip.name,
      owner: trip.owner,
      ownerId: trip.ownerId,
      startDate: trip.startDate,
      status: trip.status as TripStatus,
      travelers: trip.travelers
        .filter((traveler) => traveler.kind === TripTravelerKind.MEMBER && traveler.userId)
        .map((traveler) => ({
          id: traveler.id,
          muted: false,
          travelModeOff: traveler.travelModeOff,
          userId: traveler.userId as string,
        })),
    };

    return {
      bookings: data.bookings.filter((booking) => booking.tripId === trip.id),
      muted,
      readOnly: isArchived(input.accessibleOwners, trip),
      trip: noticeTrip,
    };
  }
}
