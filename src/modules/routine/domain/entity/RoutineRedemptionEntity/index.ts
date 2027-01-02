import { RoutineRedemptionResolution, RoutineRedemptionStatus } from '@routine/domain/enum';

// Spec 189: a request for a reward. Names and the reward are snapshots (the reward can be edited or archived, the user deleted).
export interface RoutineRedemptionEntity {
  createdAt: Date;
  familyId: string;
  id: string;
  note: null | string;
  points: number;
  refuseReason: null | string;
  // Null once the requester's account is gone.
  requestedById: null | string;
  requestedByName: string;
  resolution: null | RoutineRedemptionResolution;
  resolvedAt: Date | null;
  resolvedById: null | string;
  resolvedByName: null | string;
  rewardId: null | string;
  rewardName: string;
  status: RoutineRedemptionStatus;
}
