// Spec 189: the points switch and the monthly goal of one family (no row = off). `goalReachedMonth` is `YYYY-MM`.
export interface RoutinePointsGoal {
  points: number;
  reward: string;
}
export interface RoutinePointsSettingsEntity {
  enabled: boolean;
  enabledAt: Date | null;
  enabledById: null | string;
  familyId: string;
  goalPoints: null | number;
  goalReachedMonth: null | string;
  goalReward: null | string;
  goalUpdatedAt: Date | null;
  goalUpdatedById: null | string;
}
