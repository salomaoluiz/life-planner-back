import { Prisma } from '@db/client';

const TRIP_ARGS = {
  select: {
    destinations: {
      orderBy: { position: 'asc' },
      select: {
        country_code: true,
        geo_elevation_m: true,
        geo_label: true,
        geo_latitude: true,
        geo_longitude: true,
        geo_resolved_at: true,
        geo_source_id: true,
        geo_status: true,
        geo_timezone: true,
        id: true,
        name: true,
        position: true,
        trip_id: true,
      },
    },
    end_date: true,
    id: true,
    name: true,
    owner: true,
    owner_id: true,
    start_date: true,
    status: true,
    travelers: {
      orderBy: { position: 'asc' },
      select: { id: true, notifications_muted: true, travel_mode_off: true, user_id: true },
      where: { kind: 'MEMBER', user_id: { not: null } },
    },
  },
} satisfies Prisma.TripDefaultArgs;
const BOOKING_ARGS = {
  select: {
    all_travelers: true,
    confirmation_code: true,
    currency: true,
    end_date: true,
    end_time: true,
    from_place: true,
    id: true,
    kind: true,
    pay_at_property: true,
    start_date: true,
    start_time: true,
    status: true,
    title: true,
    to_place: true,
    total_amount: true,
    travelers: { select: { traveler_id: true } },
    trip_id: true,
  },
} satisfies Prisma.TripBookingDefaultArgs;

export const NOTICE_ARGS = { BOOKING_ARGS, TRIP_ARGS };
export interface ITripNoticeDatasource {
  deleteBudgetStatesOfMember(userId: string, familyId: string): Promise<number>;
  findBookings(tripIds: string[]): Promise<NoticeBookingRow[]>;
  findChecklist(tripIds: string[]): Promise<NoticeChecklistRow[]>;
  findReminderUserIds(from: string, to: string): Promise<string[]>;
  findTrips(userIds: string[], from: string, to: string): Promise<NoticeTripRow[]>;
  getBudgetStates(
    tripIds: string[],
    userIds: string[],
  ): Promise<{ total_state: 'OK' | 'OVER' | 'WARNING'; trip_id: string; user_id: string }[]>;
  isMuted(tripId: string, userId: string): Promise<boolean | null>;
  saveBudgetState(tripId: string, userId: string, state: 'OK' | 'OVER' | 'WARNING'): Promise<void>;
  setMuted(tripId: string, userId: string, muted: boolean): Promise<number>;
}
export type NoticeBookingRow = Prisma.TripBookingGetPayload<typeof BOOKING_ARGS>;
export type NoticeChecklistRow = Prisma.TripChecklistItemGetPayload<{
  select: {
    days_before: true;
    done_at: true;
    id: true;
    title: true;
    traveler_id: true;
    trip_id: true;
  };
}>;
export type NoticeTripRow = Prisma.TripGetPayload<typeof TRIP_ARGS>;
