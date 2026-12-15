import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

export interface ResolveSettlementInput extends SettlementBaseInput {
  currency: string;
  financeMode: TripSettlementFinanceMode;
  from: string;
  kind: TripSettlementKind;
  to: string;
}
export interface SettlementBaseInput {
  accessibleOwners: OwnerAccess[];
  tripId: string;
}
export interface SettlementWriteInput extends SettlementBaseInput {
  userId: string;
}
