import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RoutineGroupInfo, RoutineGroupType, RoutineRow } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const routineAccessibleOwners: OwnerAccess[] = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
export const familyRoutine = {
  archived: false,
  id: 'routine-1',
  ownerId: 'fam-1',
  ownerType: OwnerType.FAMILY,
};
export const personalRoutine = {
  archived: false,
  id: 'routine-2',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
};

export function routineGroup(overrides: Partial<RoutineGroupInfo> = {}): RoutineGroupInfo {
  return {
    externallyLocked: false,
    groupId: 'g1',
    groupType: RoutineGroupType.SINGLE,
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    routineId: null,
    stockPurchase: false,
    systemRow: false,
    transfer: false,
    ...overrides,
  };
}
export function routineRepositorySpies() {
  return {
    findCandidates: jest.fn(),
    findGroups: jest.fn(),
    findRowById: jest.fn(),
    findSuggestions: jest.fn(),
    linkGroups: jest.fn(),
    unlinkRow: jest.fn(),
    updateRowTask: jest.fn(),
  };
}
export function routineRow(overrides: Partial<RoutineRow> = {}): RoutineRow {
  return {
    id: 'row-1',
    installmentNumber: null,
    installmentPlanId: null,
    occurrenceNumber: null,
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    recurrenceId: null,
    routineId: 'routine-1',
    routineTaskId: null,
    splitId: null,
    ...overrides,
  };
}
