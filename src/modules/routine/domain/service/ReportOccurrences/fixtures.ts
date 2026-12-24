import { DayTask } from '@routine/domain/entity/DayTask';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { ReportMark } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineMarkStatus } from '@routine/domain/enum';
import {
  dailyFamilyTask,
  rotatingTask,
  weeklyTask,
} from '@routine/domain/service/MissedStreak/fixtures';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export { dailyFamilyTask, rotatingTask, weeklyTask };

// Thursday.
export const REPORT_TODAY = '2026-12-24';
export const REPORT_CLOCK = { minutes: 600, today: REPORT_TODAY };
export const REPORT_ZONE = 'America/Sao_Paulo';

export function overridesOf(
  rows: { dueDate: string; taskId: string; userId: string }[],
): Map<string, RoutineTurnOverride> {
  return new Map(rows.map((row) => [ownerKey(row.taskId, row.dueDate), overrideFixture(row)]));
}
export function personalDaily(overrides: Partial<DayTask> = {}): DayTask {
  const task = dailyFamilyTask();

  return {
    ...task,
    routine: { ...task.routine, id: 'routine-p', ownerId: 'user-a', ownerType: OwnerType.USER },
    ...overrides,
  };
}
export function reportMark(
  taskId: string,
  dueDate: string,
  status: RoutineMarkStatus = RoutineMarkStatus.DONE,
  overrides: Partial<ReportMark> = {},
): ReportMark {
  return {
    doneById: status === RoutineMarkStatus.DONE ? 'user-a' : null,
    doneOn: dueDate,
    dueDate,
    status,
    taskId,
    turnUserId: null,
    weight: null,
    ...overrides,
  };
}
