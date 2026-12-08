import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

export function bookingFixture(overrides: Partial<TripBookingEntity> = {}): TripBookingEntity {
  return {
    address: null,
    allTravelers: true,
    confirmationCode: 'HB-55120',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    currency: null,
    destinationId: null,
    endDate: '2027-04-16',
    endTime: '11:00',
    flightNumber: null,
    fromPlace: null,
    id: 'book-1',
    kind: TripBookingKind.LODGING,
    notes: null,
    payAtProperty: false,
    phone: null,
    startDate: '2027-04-13',
    startTime: '15:00',
    status: TripBookingStatus.CONFIRMED,
    supplier: 'Hotel Alfama',
    title: 'Hotel Alfama Lisboa',
    toPlace: null,
    totalAmount: null,
    travelerIds: [],
    tripId: 'trip-1',
    url: null,
    ...overrides,
  };
}
export function bookingRepositorySpies() {
  return {
    countByTrip: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    findById: jest.fn(),
    listByTrip: jest.fn(),
    save: jest.fn(),
  };
}
