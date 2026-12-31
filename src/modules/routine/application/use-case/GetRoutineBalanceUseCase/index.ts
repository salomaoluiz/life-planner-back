import { ForbiddenException, Inject } from '@nestjs/common';

import { BalanceQueryInput, BalanceQuerySchema } from '@routine/application/dto/Balance';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { ROUTINE_BALANCE_WEEKS, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { daysBetween, weekBounds } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import {
  balance,
  doneLoads,
  loadsForWeek,
  LoadTask,
  MemberLoad,
  MemberTaskLoad,
  MoveSuggestion,
  suggestMoves,
  UnassignedTaskLoad,
  WeekPhase,
  weekPhase,
  weekRangeOf,
} from '@routine/domain/service/RoutineLoad';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface BalanceData {
  balance: { balanced: boolean; mean: number; spread: number; tolerance: number } | null;
  familyId: string;
  members: {
    done: number;
    name: string;
    planned: number;
    taskCount: number;
    tasks: MemberTaskLoad[];
    userId: string;
  }[];
  readOnly: boolean;
  suggestions: MoveSuggestion[];
  unassigned: { planned: number; tasks: UnassignedTaskLoad[] };
  week: { from: string; phase: WeekPhase; to: string };
}

// `overridden` is internal (a move suggestion never starts from an override): the contract has no such field.
function publicTask(task: MemberTaskLoad): MemberTaskLoad {
  const copy = { ...task };

  delete copy.overridden;

  return copy;
}
function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// Spec 176 FR 4-9: two reads (the family tasks, the done weights of the week); the loads, status and suggestions are pure.
// Spec 177 FR 24 adds a third: the overrides of the week.
export class GetRoutineBalanceUseCase implements UseCaseWithParams<BalanceQueryInput, BalanceData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: BalanceQueryInput): Promise<BalanceData> {
    const input = validate(BalanceQuerySchema, params);
    const { clock, familyId } = input;

    return withRoutineErrors(async () => {
      const member = input.accessibleOwners.some(
        (access) => access.owner === OwnerType.FAMILY && access.ownerId === familyId,
      );

      if (!member) {
        throw new ForbiddenException();
      }

      const currentMonday = weekBounds(clock.today).from;
      const monday = input.week ?? currentMonday;

      if (weekBounds(monday).from !== monday) {
        throw new RoutineError(RoutineErrorCode.WEEK_NOT_MONDAY, 'The week must start on a Monday');
      }

      if (Math.abs(daysBetween(currentMonday, monday)) > ROUTINE_BALANCE_WEEKS * 7) {
        throw new RoutineError(RoutineErrorCode.WEEK_OUT_OF_RANGE, 'The week is out of range');
      }

      const week = weekRangeOf(monday);
      const phase = weekPhase(week, clock.today);
      const readOnly = isOwnerArchived(input.accessibleOwners, {
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      });
      const ordered = [...input.members].sort(
        (a, b) =>
          Number(b.userId === input.userId) - Number(a.userId === input.userId) ||
          a.name.localeCompare(b.name) ||
          a.userId.localeCompare(b.userId),
      );
      const memberIds = ordered.map((item) => item.userId);
      const loadedTasks = await this.marks.findFamilyTasks(familyId);
      // Spec 185: a task counting from the last time done needs its latest mark (read only when such a task exists).
      const floatingTaskIds = markScope(loadedTasks).floatingTaskIds;
      const familyTasks = attachFloating(
        loadedTasks,
        floatingTaskIds.length === 0
          ? []
          : await this.marks.findMarks({
              floatingTaskIds,
              from: week.from,
              onceTaskIds: [],
              taskIds: floatingTaskIds,
              to: week.to,
            }),
      );
      const doneRows = await this.marks.sumDoneWeights({
        familyId,
        from: week.from,
        to: week.to,
      });
      const overrides = new Map<string, RoutineTurnOverride>(
        (
          await this.swaps.findOverridesBetween(
            familyTasks.map((task) => task.id),
            week.from,
            week.to,
          )
        ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
      );
      const tasks: LoadTask[] = familyTasks.map((task) => ({
        assigneeIds: task.assigneeIds,
        assignmentMode: task.assignmentMode,
        endDate: task.endDate,
        floating: task.floating,
        frequency: task.frequency,
        id: task.id,
        name: task.name,
        rotation: task.rotation,
        routineId: task.routineId,
        routineName: task.routine.name,
        startDate: task.startDate,
        weight: task.weight,
      }));
      const { members, unassigned } = loadsForWeek({ memberIds, overrides, tasks, week });
      const done = doneLoads(doneRows, memberIds);
      // loadsForWeek lists every member id (zero when empty), so the lookup never misses.
      function loadOf(id: string): MemberLoad {
        return members.get(id) as MemberLoad;
      }
      const status = balance(memberIds.map((id) => loadOf(id).planned));
      const withStatus = phase !== 'PAST';
      const suggestions =
        withStatus && !readOnly && !status.balanced
          ? suggestMoves({ loads: members, memberIds, tasks, week })
          : [];

      return {
        balance: withStatus
          ? {
              balanced: status.balanced,
              mean: round(status.mean),
              spread: status.spread,
              tolerance: round(status.tolerance),
            }
          : null,
        familyId,
        members: ordered.map((item) => {
          const load = loadOf(item.userId);

          return {
            done: done.get(item.userId) as number,
            name: item.name,
            planned: load.planned,
            taskCount: load.tasks.length,
            tasks: load.tasks.map(publicTask),
            userId: item.userId,
          };
        }),
        readOnly,
        suggestions,
        unassigned,
        week: { from: week.from, phase, to: week.to },
      };
    });
  }
}
