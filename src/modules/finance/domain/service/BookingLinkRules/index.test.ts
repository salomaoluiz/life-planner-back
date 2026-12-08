import { tripGroup, tripRow } from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType, TripLinkRefusal } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  bookingLinkRefusal,
  BookingPaymentState,
  bookingPaymentState,
  groupOfRow,
  signedBookingValue,
} from './index';

const trip = { id: 'trip-1', owner: OwnerType.FAMILY, ownerId: 'fam-1' };
const actor = { userId: 'user-1' };

describe('BookingLinkRules', () => {
  it('SHOULD refuse transfers, groups of another booking, groups of another trip', () => {
    expect(bookingLinkRefusal(trip, actor, tripGroup({ groupType: TripGroupType.TRANSFER }))).toBe(
      TripLinkRefusal.TRANSFER,
    );
    expect(bookingLinkRefusal(trip, actor, tripGroup({ bookingId: 'b2', tripId: 'trip-1' }))).toBe(
      TripLinkRefusal.OTHER_BOOKING,
    );
    expect(bookingLinkRefusal(trip, actor, tripGroup({ tripId: 'trip-2' }))).toBe(
      TripLinkRefusal.ALREADY_IN_TRIP,
    );
  });

  it('SHOULD accept a group with no trip or already in this trip, and check the owner', () => {
    expect(bookingLinkRefusal(trip, actor, tripGroup())).toBeNull();
    expect(bookingLinkRefusal(trip, actor, tripGroup({ tripId: 'trip-1' }))).toBeNull();
    expect(
      bookingLinkRefusal(
        trip,
        actor,
        tripGroup({ owner: OwnerType.USER, ownerId: 'user-2', tripId: 'trip-1' }),
      ),
    ).toBe(TripLinkRefusal.OWNER_NOT_ALLOWED);
    expect(bookingLinkRefusal(trip, actor, tripGroup({ stockPurchase: true }))).toBe(
      TripLinkRefusal.STOCK_PURCHASE,
    );
  });

  it('SHOULD tell paid from scheduled', () => {
    expect(bookingPaymentState(tripRow({ paid: true }))).toBe(BookingPaymentState.PAID);
    expect(bookingPaymentState(tripRow({ paid: false }))).toBe(BookingPaymentState.SCHEDULED);
    expect(bookingPaymentState(tripRow({ creditCardId: 'card-1', paid: null }))).toBe(
      BookingPaymentState.PAID,
    );
    expect(bookingPaymentState(tripRow({ creditCardId: 'card-1', projected: true }))).toBe(
      BookingPaymentState.SCHEDULED,
    );
    expect(bookingPaymentState(tripRow({ installmentPlanId: 'p1', paid: null }))).toBe(
      BookingPaymentState.PAID,
    );
  });

  it('SHOULD sign income as negative and find the group of a row', () => {
    expect(signedBookingValue(tripRow({ value: 500 }))).toBe(500);
    expect(signedBookingValue(tripRow({ type: 'INCOME' as never, value: 500 }))).toBe(-500);
    expect(groupOfRow(tripRow({ splitId: 's1' }))).toEqual({
      groupId: 's1',
      groupType: TripGroupType.SPLIT,
    });
    expect(groupOfRow(tripRow({ id: 'r9' }))).toEqual({
      groupId: 'r9',
      groupType: TripGroupType.SINGLE,
    });
  });
});
