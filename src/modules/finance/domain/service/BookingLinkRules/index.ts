import {
  TripGroupInfo,
  TripGroupRef,
  TripGroupType,
  TripLinkRefusal,
  TripRow,
} from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import {
  isOwnerLinkable,
  linkRefusal,
  TripLinkActor,
  TripLinkTarget,
} from '@finance/domain/service/TripLinkRules';

export const MAX_BOOKING_GROUPS = 20;

// Spec 151 FR 14: a linked row is Paid when it is an account row marked paid, a card purchase or an installment row
// that is not projected; Scheduled when it is still to happen (unpaid account row, projected purchase or occurrence).
export enum BookingPaymentState {
  PAID = 'PAID',
  SCHEDULED = 'SCHEDULED',
}

export function bookingPaymentState(
  row: Pick<TripRow, 'creditCardId' | 'installmentPlanId' | 'paid' | 'projected'>,
): BookingPaymentState {
  if (row.projected) {
    return BookingPaymentState.SCHEDULED;
  }
  if (row.creditCardId !== null || row.installmentPlanId !== null || row.paid === true) {
    return BookingPaymentState.PAID;
  }

  return BookingPaymentState.SCHEDULED;
}
// Expense positive, income negative (a refund lowers what was paid).
export function groupOfRow(row: TripRow): TripGroupRef {
  if (row.splitId) {
    return { groupId: row.splitId, groupType: TripGroupType.SPLIT };
  }
  if (row.installmentPlanId) {
    return { groupId: row.installmentPlanId, groupType: TripGroupType.INSTALLMENT_PLAN };
  }
  if (row.recurrenceId) {
    return { groupId: row.recurrenceId, groupType: TripGroupType.RECURRENCE };
  }

  return { groupId: row.id, groupType: TripGroupType.SINGLE };
}
export function signedBookingValue(row: Pick<TripRow, 'type' | 'value'>): number {
  return row.type === TransactionType.EXPENSE ? row.value : -row.value;
}

// Spec 151 FR 13 and section 7: the reasons a group cannot be linked to a booking of `trip`, in the order the spec
// lists them; null when it can. A group already in this trip skips the checks that only matter for a new link.
export function bookingLinkRefusal(
  trip: { id: string } & TripLinkTarget,
  actor: TripLinkActor,
  group: TripGroupInfo,
): null | TripLinkRefusal {
  if (group.groupType === TripGroupType.TRANSFER) {
    return TripLinkRefusal.TRANSFER;
  }
  if (group.bookingId !== null) {
    return TripLinkRefusal.OTHER_BOOKING;
  }
  if (group.tripId !== null && group.tripId !== trip.id) {
    return TripLinkRefusal.ALREADY_IN_TRIP;
  }
  if (group.tripId === null) {
    return linkRefusal(trip, actor, group);
  }

  return isOwnerLinkable(trip, actor, group) ? null : TripLinkRefusal.OWNER_NOT_ALLOWED;
}
