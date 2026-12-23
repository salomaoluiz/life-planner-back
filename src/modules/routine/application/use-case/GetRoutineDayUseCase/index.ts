import { ForbiddenException, Inject } from '@nestjs/common';

import { DayQueryInput, DayQuerySchema } from '@routine/application/dto/Mark';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { DayRoutine } from '@routine/domain/entity/DayTask';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineSwapStatus,
  SWAP_FEEDBACK_HOURS,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { build, DayResult } from '@routine/domain/service/DayOccurrences';
import { addDays } from '@routine/domain/service/LocalDay';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { isIncoming, nobodyLeft } from '@routine/domain/service/SwapView';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface DayData extends DayResult {
  date: string;
  // Spec 177: OPEN, not expired requests the viewer can accept or refuse (family not archived, not dismissed by them).
  incomingRequests: number;
  // Spec 177 FR 13: the ids of the viewer's open-to-the-family requests that every eligible member dismissed.
  nobodyLeft: Set<string>;
  routines: Map<string, { readOnly: boolean } & DayRoutine>;
}

// Spec 174 FR 7-12: the active tasks of the readable owners and the marks of the window, the rest is pure. Spec 177 adds the
// overrides of the window and the requests of the viewer (4 reads, 2 more than before; none for a user without a family).
export class GetRoutineDayUseCase implements UseCaseWithParams<DayQueryInput, DayData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: DayQueryInput): Promise<DayData> {
    const input = validate(DayQuerySchema, params);
    const { clock } = input;
    const date = input.date ?? clock.today;

    return withRoutineErrors(async () => {
      if (
        date < addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS) ||
        date > addDays(clock.today, ROUTINE_MARK_WINDOW_DAYS)
      ) {
        throw new RoutineError(RoutineErrorCode.DATE_OUT_OF_RANGE, 'The day is out of range');
      }

      const owners =
        input.ownerId === undefined
          ? input.accessibleOwners
          : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

      if (owners.length === 0) {
        throw new ForbiddenException();
      }

      const tasks = await this.marks.findDayTasks(owners);
      // The week of a TIMES_PER_WEEK task reaches 6 days beyond the window, hence the extra week on each side.
      const first = date < clock.today ? date : clock.today;
      const last = date > clock.today ? date : clock.today;
      const from = addDays(first, -ROUTINE_MARK_WINDOW_DAYS);
      const to = addDays(last, ROUTINE_MARK_WINDOW_DAYS);
      const marks = await this.marks.findMarks({
        from,
        onceTaskIds: tasks
          .filter((task) => task.frequency.kind === RoutineFrequencyKind.ONCE)
          .map((task) => task.id),
        taskIds: tasks.map((task) => task.id),
        to,
      });
      const now = input.now ?? new Date();
      // Overrides only exist on family tasks, so a personal-only day skips both reads.
      const familyTaskIds = tasks
        .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
        .map((task) => task.id);
      const overrides = new Map<string, RoutineTurnOverride>(
        (await this.swaps.findOverridesBetween(familyTaskIds, from, to)).map((override) => [
          ownerKey(override.taskId, override.dueDate),
          override,
        ]),
      );
      const familyIds = [
        ...new Set(
          owners
            .filter((access) => access.owner === OwnerType.FAMILY)
            .map((access) => access.ownerId),
        ),
      ];
      const viewerId = input.userId ?? null;
      const { dismissed, requests } =
        viewerId === null || familyIds.length === 0
          ? { dismissed: new Map<string, string[]>(), requests: [] as RoutineSwapRequestEntity[] }
          : await this.swaps.findRequestsForFamilies({
              familyIds,
              since: new Date(now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000),
              userId: viewerId,
            });
      const day = build({ clock, date, marks, now, overrides, requests, tasks, viewerId });
      const archived = new Set(
        input.accessibleOwners
          .filter((access) => access.owner === OwnerType.FAMILY && access.archived)
          .map((access) => access.ownerId),
      );
      const incomingRequests =
        viewerId === null
          ? 0
          : requests.filter(
              (request) =>
                !archived.has(request.familyId) &&
                isIncoming(request, {
                  dismissedBy: dismissed.get(request.id) ?? [],
                  now,
                  viewerId,
                }),
            ).length;
      const nobody = await this.nobodyLeft({
        dismissed,
        loadMemberIds: input.loadMemberIds,
        now,
        requests,
        viewerId,
      });
      const routines = new Map<string, { readOnly: boolean } & DayRoutine>();

      for (const list of [day.items, day.previous, day.upcoming, day.weekGoals]) {
        for (const occurrence of list) {
          const routine = occurrence.task.routine;

          routines.set(routine.id, {
            ...routine,
            readOnly: isOwnerArchived(input.accessibleOwners, {
              owner: routine.ownerType,
              ownerId: routine.ownerId,
            }),
          });
        }
      }

      return { ...day, date, incomingRequests, nobodyLeft: nobody, routines };
    });
  }

  // The viewer's OPEN requests open to the family; the member list is only loaded when there is one.
  private async nobodyLeft(input: {
    dismissed: Map<string, string[]>;
    loadMemberIds?: (familyId: string) => Promise<string[]>;
    now: Date;
    requests: RoutineSwapRequestEntity[];
    viewerId: null | string;
  }): Promise<Set<string>> {
    const { dismissed, loadMemberIds, now, requests, viewerId } = input;
    const openToFamily = requests.filter(
      (request) =>
        request.requesterId === viewerId &&
        request.targetUserId === null &&
        effectiveStatus(request, now) === RoutineSwapStatus.OPEN,
    );
    const result = new Set<string>();

    if (loadMemberIds === undefined || openToFamily.length === 0) {
      return result;
    }

    const members = new Map<string, string[]>();

    for (const request of openToFamily) {
      if (!members.has(request.familyId)) {
        members.set(request.familyId, await loadMemberIds(request.familyId));
      }

      if (
        nobodyLeft(request, {
          dismissedBy: dismissed.get(request.id) ?? [],
          memberIds: members.get(request.familyId) ?? [],
        })
      ) {
        result.add(request.id);
      }
    }

    return result;
  }
}
