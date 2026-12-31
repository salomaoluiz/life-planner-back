import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  RoutineExpenseRow,
  RoutineGroupInfo,
  RoutineGroupType,
  RoutineRow,
} from '@finance/domain/entity/RoutineLink';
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

export function routineExpenseRow(overrides: Partial<RoutineExpenseRow> = {}): RoutineExpenseRow {
  return {
    categoryId: 'cat-1',
    currency: 'BRL',
    date: '2026-12-03',
    description: 'Vet',
    groupId: 'row-1',
    groupType: RoutineGroupType.SINGLE,
    id: 'row-1',
    isCardRow: false,
    kind: 'EXPENSE',
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    paid: true,
    projected: false,
    sourceName: 'Nubank',
    taskId: null,
    value: 1000,
    ...overrides,
  };
}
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
    countRows: jest.fn(),
    findCandidates: jest.fn(),
    findGroups: jest.fn(),
    findRowById: jest.fn(),
    findRowsPage: jest.fn(),
    findSuggestions: jest.fn(),
    findTotals: jest.fn(),
    linkGroups: jest.fn(),
    unlinkRow: jest.fn(),
    unlinkUserFromFamilyRoutines: jest.fn(),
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
