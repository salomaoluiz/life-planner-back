import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { SharePersonEntity, ShareTargetRef } from '@travel/domain/entity/TripSplitEntity';
import { TripShareDefaultRule, TripShareMode, TripShareState } from '@travel/domain/enum';
import { ViewTarget } from '@travel/domain/service/TripSplitView';

// Spec 159: what finance reports about the trip, passed by the API (modules never import each other).
export type BulkShareAction = 'EQUAL_ALL' | 'OURS' | 'UNDECIDED';
export interface SetSharePeopleInput {
  mode?: TripShareMode;
  people?: SharePersonEntity[];
  state: TripShareState;
}
export interface SetSplitSettingsInput extends SplitWriteInput {
  defaultRule: TripShareDefaultRule;
  enabled: boolean;
}
export interface SetTripShareInput extends SetSharePeopleInput, SplitFinanceInput, SplitWriteInput {
  target: ShareTargetRef;
}
export interface SplitBaseInput {
  accessibleOwners: OwnerAccess[];
  tripId: string;
}
export interface SplitFinanceInput {
  blocked: string[];
  missingRate: string[];
  targets: ViewTarget[];
}
export interface SplitWriteInput extends SplitBaseInput {
  userId: string;
}
