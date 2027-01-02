import {
  RedemptionRow,
  RewardRow,
  SettingsRow,
} from '@routine/data/repository/datasource/IRoutinePointsDatasource';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { RoutineRedemptionResolution, RoutineRedemptionStatus } from '@routine/domain/enum';

export function toRedemptionEntity(row: RedemptionRow): RoutineRedemptionEntity {
  return {
    createdAt: row.created_at,
    familyId: row.family_id,
    id: row.id,
    note: row.note,
    points: row.points,
    refuseReason: row.refuse_reason,
    requestedById: row.requested_by_id,
    requestedByName: row.requested_by_name,
    resolution: row.resolution as null | RoutineRedemptionResolution,
    resolvedAt: row.resolved_at,
    resolvedById: row.resolved_by_id,
    resolvedByName: row.resolved_by_name,
    rewardId: row.reward_id,
    rewardName: row.reward_name,
    status: row.status as RoutineRedemptionStatus,
  };
}
export function toRewardEntity(row: RewardRow): RoutineRewardEntity {
  return {
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    createdById: row.created_by_id,
    description: row.description,
    familyId: row.family_id,
    id: row.id,
    name: row.name,
    nameKey: row.name_key,
    points: row.points,
    position: row.position,
  };
}
export function toSettingsEntity(row: SettingsRow): RoutinePointsSettingsEntity {
  return {
    enabled: row.enabled,
    enabledAt: row.enabled_at,
    enabledById: row.enabled_by_id,
    familyId: row.family_id,
    goalPoints: row.goal_points,
    goalReachedMonth: row.goal_reached_month,
    goalReward: row.goal_reward,
    goalUpdatedAt: row.goal_updated_at,
    goalUpdatedById: row.goal_updated_by_id,
  };
}
