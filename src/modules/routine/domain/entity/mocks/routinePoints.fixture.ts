import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { RoutineRedemptionStatus } from '@routine/domain/enum';
import { IRoutinePointsRepository, PointsTx } from '@routine/domain/repository';

export function pointsRepositorySpies(): Record<keyof IRoutinePointsRepository, jest.Mock> {
  return {
    cancelOpenByMember: jest.fn().mockResolvedValue(0),
    deleteByFamily: jest.fn().mockResolvedValue(undefined),
    deleteOpenByUser: jest.fn().mockResolvedValue(0),
    findRedemption: jest.fn().mockResolvedValue(null),
    findReward: jest.fn().mockResolvedValue(null),
    findSettingsByFamilies: jest.fn().mockResolvedValue([]),
    readHomePoints: jest.fn().mockResolvedValue([]),
    readLedger: jest.fn().mockResolvedValue({ items: [] }),
    readOverview: jest.fn(),
    withLock: jest.fn(),
  };
}
export function pointsTxSpies(): Record<keyof PointsTx, jest.Mock> {
  return {
    archiveReward: jest.fn().mockResolvedValue(undefined),
    availableOf: jest.fn().mockResolvedValue({ earned: 0, reserved: 0, spent: 0 }),
    clearGoal: jest.fn(),
    countActiveRewards: jest.fn().mockResolvedValue(0),
    createRedemption: jest.fn(),
    createReward: jest.fn(),
    findActiveRewardByKey: jest.fn().mockResolvedValue(null),
    findRedemption: jest.fn().mockResolvedValue(null),
    findReward: jest.fn().mockResolvedValue(null),
    getSettings: jest.fn().mockResolvedValue(settingsFixture()),
    markGoalReached: jest.fn().mockResolvedValue(true),
    monthEarned: jest.fn().mockResolvedValue(0),
    resolveRedemption: jest.fn(),
    setEnabled: jest.fn(),
    setGoal: jest.fn(),
    updateReward: jest.fn(),
  };
}
export function redemptionFixture(
  overrides: Partial<RoutineRedemptionEntity> = {},
): RoutineRedemptionEntity {
  return {
    createdAt: new Date('2027-01-02T10:00:00.000Z'),
    familyId: 'fam-1',
    id: 'q-1',
    note: null,
    points: 120,
    refuseReason: null,
    requestedById: 'user-1',
    requestedByName: 'Ana',
    resolution: null,
    resolvedAt: null,
    resolvedById: null,
    resolvedByName: null,
    rewardId: 'w-1',
    rewardName: 'Breakfast in bed',
    status: RoutineRedemptionStatus.REQUESTED,
    ...overrides,
  };
}
export function rewardFixture(overrides: Partial<RoutineRewardEntity> = {}): RoutineRewardEntity {
  return {
    archivedAt: null,
    createdAt: new Date('2027-01-02T10:00:00.000Z'),
    createdById: 'user-1',
    description: null,
    familyId: 'fam-1',
    id: 'w-1',
    name: 'Breakfast in bed',
    nameKey: 'breakfast in bed',
    points: 120,
    position: 1,
    ...overrides,
  };
}
export function settingsFixture(
  overrides: Partial<RoutinePointsSettingsEntity> = {},
): RoutinePointsSettingsEntity {
  return {
    enabled: true,
    enabledAt: new Date('2027-01-01T10:00:00.000Z'),
    enabledById: 'user-1',
    familyId: 'fam-1',
    goalPoints: null,
    goalReachedMonth: null,
    goalReward: null,
    goalUpdatedAt: null,
    goalUpdatedById: null,
    ...overrides,
  };
}
