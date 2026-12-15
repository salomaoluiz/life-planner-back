import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

// Spec 160. Dates are ISO days; money is minor units of `currency` (`amountBrl` in BRL cents).
export interface SettlementSide {
  household: boolean;
  travelerIds: string[];
}
export interface TripSettlementEntity {
  amount: number;
  amountBrl: number;
  createdBy: null | string;
  currency: string;
  date: string;
  financeMode: TripSettlementFinanceMode;
  from: SettlementSide;
  fxRate: null | string;
  fxRateSource: null | string;
  id: string;
  kind: TripSettlementKind;
  linkedPreviousCategoryId: null | string;
  note: null | string;
  to: SettlementSide;
  transactionId: null | string;
  tripId: string;
}
export type TripSettlementInput = Omit<TripSettlementEntity, 'createdBy' | 'id' | 'tripId'>;
