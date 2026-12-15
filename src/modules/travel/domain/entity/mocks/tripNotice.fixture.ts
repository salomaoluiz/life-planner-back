import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { NoticeBooking, NoticeTrip } from '@travel/domain/entity/TripNoticeEntity';
import { TripBookingKind, TripBookingStatus, TripStatus } from '@travel/domain/enum';
import { ITripNoticeRepository } from '@travel/domain/repository';

export function noticeBookingFixture(overrides: Partial<NoticeBooking> = {}): NoticeBooking {
  return {
    allTravelers: true,
    confirmationCode: 'CODE12',
    currency: null,
    endDate: null,
    endTime: null,
    fromPlace: 'GRU',
    id: 'booking-1',
    kind: TripBookingKind.FLIGHT,
    payAtProperty: false,
    startDate: '2027-02-10',
    startTime: '20:10',
    status: TripBookingStatus.CONFIRMED,
    title: 'Flight',
    toPlace: 'LIS',
    totalAmount: null,
    travelerIds: [],
    tripId: 'trip-1',
    ...overrides,
  };
}
export function noticeTripFixture(overrides: Partial<NoticeTrip> = {}): NoticeTrip {
  return {
    destinations: [],
    endDate: '2027-02-20',
    id: 'trip-1',
    name: 'Portugal',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    startDate: '2027-02-10',
    status: TripStatus.PLANNING,
    travelers: [{ id: 'traveler-1', muted: false, travelModeOff: false, userId: 'user-1' }],
    ...overrides,
  };
}
export function tripNoticeRepositorySpies(): Record<keyof ITripNoticeRepository, jest.Mock> {
  return {
    deleteBudgetStatesOfMember: jest.fn(),
    findData: jest.fn(),
    findReminderUserIds: jest.fn(),
    getBudgetStates: jest.fn(),
    isMuted: jest.fn(),
    saveBudgetState: jest.fn(),
    setMuted: jest.fn(),
  };
}
