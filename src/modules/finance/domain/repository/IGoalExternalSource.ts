import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { GoalSourceKind } from '@finance/domain/service/GoalSavings';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 168 FR 4, 22: what finance needs from the investment and travel modules. Finance only knows this port; the API
// layer binds it (modules never import each other).
export interface GoalAssetFigure {
  archived: boolean;
  assetClass: string;
  // The BUY gross of the contribution period (BRL cents).
  contribution: number;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  // A USD asset with no dollar rate: its value counts 0 ("sem cotação do dólar").
  rateMissing: boolean;
  // BRL cents at each asked day.
  values: Record<string, number>;
}
export interface GoalTripCard {
  color: string;
  deadline: string;
  icon: string;
  percentBp: number;
  perMonth: number;
  saved: number;
  state: 'BEHIND' | 'DONE' | 'ON_TRACK' | 'PLAN_ONLY';
  target: number;
  tripId: string;
  tripName: string;
}
// A source of a trip goal (161), for the overlap warning: trip sources always count their whole value.
export interface GoalTripGoals {
  cards: GoalTripCard[];
  sources: GoalTripSourceRef[];
}
export interface GoalTripSourceRef {
  capped: boolean;
  id: string;
  kind: GoalSourceKind;
  tripId: string;
  tripName: string;
}
export type IGoalExternalSource = {
  assetFigures(params: {
    assetIds: string[];
    contributions: { from: string; to: string } | null;
    dates: string[];
    today: string;
  }): Promise<GoalAssetFigure[]>;
  // The 161 goals of the trips the owners can read whose state is not FINISHED. `cards: false` skips the numbers.
  tripGoals(params: {
    cards: boolean;
    owners: OwnerAccess[];
    today: string;
  }): Promise<GoalTripGoals>;
};

export const GOAL_EXTERNAL_SOURCE = 'IGoalExternalSource';
