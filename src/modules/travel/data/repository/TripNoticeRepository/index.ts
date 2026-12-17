import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { toDestinationEntity } from '@travel/data/datasource/mapper/TripMapper';
import {
  ITripNoticeDatasource,
  NoticeBookingRow,
  NoticeChecklistRow,
  NoticeTripRow,
} from '@travel/data/repository/datasource/ITripNoticeDatasource';
import {
  BudgetNoticeLevel,
  BudgetNoticeState,
  NoticeBooking,
  NoticeChecklistItem,
  NoticeData,
  NoticeTrip,
} from '@travel/domain/entity/TripNoticeEntity';
import { TripBookingKind, TripBookingStatus, TripStatus } from '@travel/domain/enum';
import { ITripNoticeRepository } from '@travel/domain/repository';

function day(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : '';
}
function time(value: Date | null): null | string {
  return value === null ? null : value.toISOString().slice(11, 16);
}
function toBooking(row: NoticeBookingRow): NoticeBooking {
  return {
    allTravelers: row.all_travelers,
    confirmationCode: row.confirmation_code,
    currency: row.currency,
    endDate: row.end_date ? day(row.end_date) : null,
    endTime: time(row.end_time),
    fromPlace: row.from_place,
    id: row.id,
    kind: row.kind as TripBookingKind,
    payAtProperty: row.pay_at_property,
    startDate: day(row.start_date),
    startTime: time(row.start_time),
    status: row.status as TripBookingStatus,
    title: row.title,
    toPlace: row.to_place,
    totalAmount: row.total_amount === null ? null : Number(row.total_amount),
    travelerIds: row.travelers.map((link) => link.traveler_id),
    tripId: row.trip_id,
  };
}
function toChecklist(row: NoticeChecklistRow): NoticeChecklistItem {
  return {
    daysBefore: row.days_before,
    doneAt: row.done_at,
    id: row.id,
    title: row.title,
    travelerId: row.traveler_id,
    tripId: row.trip_id,
  };
}
function toTrip(row: NoticeTripRow): NoticeTrip {
  return {
    destinations: row.destinations.map(toDestinationEntity),
    endDate: day(row.end_date),
    id: row.id,
    name: row.name,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
    startDate: day(row.start_date),
    status: row.status as TripStatus,
    travelers: row.travelers.flatMap((traveler) =>
      traveler.user_id
        ? [
            {
              id: traveler.id,
              muted: traveler.notifications_muted,
              travelModeOff: traveler.travel_mode_off,
              userId: traveler.user_id,
            },
          ]
        : [],
    ),
  };
}

@Injectable()
export class TripNoticeRepository implements ITripNoticeRepository {
  constructor(
    @Inject('ITripNoticeDatasource') private readonly datasource: ITripNoticeDatasource,
  ) {}

  async deleteBudgetStatesOfMember(userId: string, familyId: string): Promise<number> {
    return this.datasource.deleteBudgetStatesOfMember(userId, familyId);
  }

  async findData(userIds: string[], from: string, to: string): Promise<NoticeData> {
    const trips = (await this.datasource.findTrips(userIds, from, to)).map(toTrip);

    if (trips.length === 0) {
      return { bookings: [], checklist: [], trips };
    }

    const ids = trips.map((trip) => trip.id);
    const [bookings, checklist] = await Promise.all([
      this.datasource.findBookings(ids),
      this.datasource.findChecklist(ids),
    ]);

    return { bookings: bookings.map(toBooking), checklist: checklist.map(toChecklist), trips };
  }

  async findReminderUserIds(from: string, to: string): Promise<string[]> {
    return this.datasource.findReminderUserIds(from, to);
  }

  async getBudgetStates(tripIds: string[], userIds: string[]): Promise<BudgetNoticeState[]> {
    const rows = await this.datasource.getBudgetStates(tripIds, userIds);

    return rows.map((row) => ({
      state: row.total_state,
      tripId: row.trip_id,
      userId: row.user_id,
    }));
  }

  async isMuted(tripId: string, userId: string): Promise<boolean | null> {
    return this.datasource.isMuted(tripId, userId);
  }

  async saveBudgetState(tripId: string, userId: string, state: BudgetNoticeLevel): Promise<void> {
    await this.datasource.saveBudgetState(tripId, userId, state);
  }

  async setMuted(tripId: string, userId: string, muted: boolean): Promise<boolean> {
    return (await this.datasource.setMuted(tripId, userId, muted)) > 0;
  }
}
