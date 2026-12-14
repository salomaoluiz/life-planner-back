import { Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripNoticeDatasource,
  NOTICE_ARGS,
  NoticeBookingRow,
  NoticeChecklistRow,
  NoticeTripRow,
} from '@travel/data/repository/datasource/ITripNoticeDatasource';

function DAY(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class TripNoticeDatasource implements ITripNoticeDatasource {
  constructor(private readonly db: Database) {}

  async deleteBudgetStatesOfMember(userId: string, familyId: string): Promise<number> {
    const result = await this.db.client.tripBudgetNoticeState.deleteMany({
      where: { trip: { owner: 'FAMILY', owner_id: familyId }, user_id: userId },
    });

    return result.count;
  }

  async findBookings(tripIds: string[]): Promise<NoticeBookingRow[]> {
    return this.db.client.tripBooking.findMany({
      ...NOTICE_ARGS.BOOKING_ARGS,
      where: { status: { not: 'CANCELLED' }, trip_id: { in: tripIds } },
    });
  }

  async findChecklist(tripIds: string[]): Promise<NoticeChecklistRow[]> {
    return this.db.client.tripChecklistItem.findMany({
      select: {
        days_before: true,
        done_at: true,
        id: true,
        title: true,
        traveler_id: true,
        trip_id: true,
      },
      where: { days_before: { not: null }, done_at: null, trip_id: { in: tripIds } },
    });
  }

  async findReminderUserIds(from: string, to: string): Promise<string[]> {
    const rows = await this.db.client.tripTraveler.findMany({
      distinct: ['user_id'],
      select: { user_id: true },
      where: {
        kind: 'MEMBER',
        notifications_muted: false,
        trip: {
          end_date: { gte: DAY(from) },
          start_date: { lte: DAY(to) },
          status: { in: ['PLANNING', 'IN_PROGRESS'] },
        },
        user_id: { not: null },
      },
    });

    return rows.flatMap((row) => (row.user_id ? [row.user_id] : []));
  }

  async findTrips(userIds: string[], from: string, to: string): Promise<NoticeTripRow[]> {
    return this.db.client.trip.findMany({
      ...NOTICE_ARGS.TRIP_ARGS,
      where: {
        end_date: { gte: DAY(from) },
        start_date: { lte: DAY(to) },
        status: { in: ['PLANNING', 'IN_PROGRESS'] },
        travelers: { some: { kind: 'MEMBER', user_id: { in: userIds } } },
      },
    });
  }

  async getBudgetStates(tripIds: string[], userIds: string[]) {
    return this.db.client.tripBudgetNoticeState.findMany({
      select: { total_state: true, trip_id: true, user_id: true },
      where: { trip_id: { in: tripIds }, user_id: { in: userIds } },
    });
  }

  async isMuted(tripId: string, userId: string): Promise<boolean | null> {
    const row = await this.db.client.tripTraveler.findFirst({
      select: { notifications_muted: true },
      where: { kind: 'MEMBER', trip_id: tripId, user_id: userId },
    });

    return row ? row.notifications_muted : null;
  }

  async saveBudgetState(
    tripId: string,
    userId: string,
    state: 'OK' | 'OVER' | 'WARNING',
  ): Promise<void> {
    await this.db.client.tripBudgetNoticeState.upsert({
      create: { total_state: state, trip_id: tripId, user_id: userId },
      update: { total_state: state, updated_at: new Date() },
      where: { trip_id_user_id: { trip_id: tripId, user_id: userId } },
    });
  }

  async setMuted(tripId: string, userId: string, muted: boolean): Promise<number> {
    const result = await this.db.client.tripTraveler.updateMany({
      data: { notifications_muted: muted },
      where: { kind: 'MEMBER', trip_id: tripId, user_id: userId },
    });

    return result.count;
  }
}
