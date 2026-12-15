import { tripRefusal } from '@travel/application/service/TripAccess';
import { SplitContext } from '@travel/application/service/TripSplitContext';
import { GuestExpenseInput, SharePersonEntity } from '@travel/domain/entity/TripSplitEntity';
import { TripShareMode, TripTravelerKind } from '@travel/domain/enum';
import { checkShare } from '@travel/domain/service/ShareAllocation';

import { shareRefusal } from './shares';

export interface GuestExpenseFields {
  amount: number;
  categoryId: null | string;
  // Whether the API found the category among the ones the trip owner may use (146).
  categoryAllowed: boolean;
  currency: string;
  date: string;
  description: string;
  // The rate of the day (145) and the amount it gives in BRL; null for BRL.
  fx: { amountBrl: number; rate: string; source: string } | null;
  notes: null | string;
  paidByTravelerId: string;
  share: { mode: TripShareMode; people: SharePersonEntity[] };
}

// Spec 159 FR 15 to 17: the rules of a guest expense, shared by create and update.
export function toGuestExpenseInput(
  context: SplitContext,
  fields: GuestExpenseFields,
): GuestExpenseInput {
  const payer = context.trip.travelers.find((traveler) => traveler.id === fields.paidByTravelerId);

  if (!payer || payer.kind !== TripTravelerKind.GUEST) {
    throw tripRefusal('GUEST_EXPENSE_PAYER_NOT_GUEST', 'Only a guest can pay an expense this way');
  }
  if (fields.currency !== 'BRL' && fields.currency !== context.trip.currency) {
    throw tripRefusal('CURRENCY_NOT_SUPPORTED', 'Use BRL or the currency of the trip');
  }
  if (fields.currency !== 'BRL' && !fields.fx) {
    throw tripRefusal('FX_RATE_REQUIRED', 'There is no rate for this day: type one');
  }
  if (fields.categoryId && !fields.categoryAllowed) {
    throw tripRefusal('CATEGORY_NOT_ALLOWED', 'This category cannot be used in this trip');
  }

  const amountBrl = fields.fx ? fields.fx.amountBrl : fields.amount;
  const refusal = checkShare({
    amount: amountBrl,
    mode: fields.share.mode,
    people: fields.share.people,
    validTravelerIds: context.travelerIds,
  });

  if (refusal) {
    throw shareRefusal(refusal);
  }

  return {
    amount: fields.amount,
    amountBrl,
    categoryId: fields.categoryId,
    currency: fields.currency,
    date: fields.date,
    description: fields.description.trim(),
    fxRate: fields.fx?.rate ?? null,
    fxRateSource: fields.fx?.source ?? null,
    notes: fields.notes,
    paidByTravelerId: fields.paidByTravelerId,
  };
}
