import { Inject } from '@nestjs/common';

import { CreateTaskInput, CreateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableRoutine,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS, RoutineErrorCode, RoutineScheduleMode } from '@routine/domain/enum';
import {
  IRoutineRepository,
  IRoutineRoomRepository,
  IRoutineStockRepository,
  RoutineRotationWrite,
} from '@routine/domain/repository';
import { attach } from '@routine/domain/service/FloatingSchedule';
import { GoalRules } from '@routine/domain/service/GoalRules';
import { anchorFor, assertValid } from '@routine/domain/service/RotationRules';
import {
  assertAssigneesForOwner,
  assertDates,
  assertLastDoneBefore,
  assertScheduleMode,
  assertTaskRoom,
  assertWeight,
} from '@routine/domain/service/RoutineRules';
import { assertLinks } from '@routine/domain/service/RoutineStockLinkRules';
import { parseTaskFrequency, TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 5-15: a task of an active routine whose owner is writable.
export class CreateRoutineTaskUseCase implements UseCaseWithParams<
  CreateTaskInput,
  RoutineTaskEntity
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
    @Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository,
  ) {}

  async execute(params: CreateTaskInput): Promise<RoutineTaskEntity> {
    const input = validate(CreateTaskSchema, params);

    return withRoutineErrors(async () => {
      const routine = await loadReadableRoutine(
        this.routines,
        input.accessibleOwners,
        input.routineId,
      );

      assertRoutineWritable(routine, input.accessibleOwners);

      // Spec 185: counting from the last time done keeps no weekdays and starts on the day of the last time done (else today).
      const mode = input.scheduleMode ?? RoutineScheduleMode.CALENDAR;
      const floating = mode === RoutineScheduleMode.FROM_LAST_DONE;
      const frequency = parseTaskFrequency(input.frequency, { floating });
      const time = parseTaskTimeOfDay(input.time);
      const endDate = input.endDate ?? null;
      const startDate = input.startDate ?? input.lastDoneBefore ?? input.clock.today;

      assertScheduleMode({ frequency, mode, rotationUnit: input.rotation?.unit });
      assertLastDoneBefore(input.lastDoneBefore, mode, input.clock.today);
      assertDates(startDate, endDate, frequency.kind);

      if (input.roomId) {
        assertTaskRoom(await this.rooms.findById(input.roomId), routine);
      }

      const memberIds =
        routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [];
      // Spec 175: a rotation is validated before the assignees (ROTATION_WITH_ASSIGNEES comes first).
      const rotation =
        input.rotation === undefined
          ? undefined
          : this.rotationWrite({ endDate, frequency, input, memberIds, mode, routine, startDate });
      const assigneeIds =
        rotation === undefined
          ? assertAssigneesForOwner({
              assigneeIds: input.assigneeIds,
              memberIds,
              ownerType: routine.owner,
              ownerUserId: input.userId,
            })
          : [];

      const weight = assertWeight({ ownerType: routine.owner, weight: input.weight });
      // Spec 191 FR 1-2: a goal needs a personal routine and a repeating task counted by the calendar.
      const goal = input.goal
        ? GoalRules.assertGoal(input.goal, {
            frequencyKind: frequency.kind,
            ownerType: routine.owner,
            scheduleMode: mode,
          })
        : null;
      // Spec 186: the links are checked before anything is written (limit, duplicates, owner, quantity); the unit is the item's.
      const links = assertLinks(input.stockItems ?? [], input.stockFacts ?? new Map(), {
        id: routine.ownerId,
        type: routine.owner,
      });

      if (await this.routines.existsTaskName(routine.id, input.name)) {
        throw routineRefusal(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
      }

      if ((await this.routines.countActiveTasks(routine.id)) >= ROUTINE_LIMITS.tasks) {
        throw routineRefusal(RoutineErrorCode.TASK_LIMIT, 'Too many tasks');
      }

      const created = await this.routines.createTask(
        routine.id,
        {
          assigneeIds,
          endDate,
          frequency,
          ...(goal === null ? {} : { goal }),
          ...(input.lastDoneBefore === undefined ? {} : { lastDoneBefore: input.lastDoneBefore }),
          ...(input.maintenance === undefined ? {} : { maintenance: input.maintenance }),
          name: input.name,
          notes: input.notes ?? null,
          ...(input.roomId === undefined ? {} : { roomId: input.roomId }),
          ...(rotation === undefined ? {} : { rotation }),
          ...(input.scheduleMode === undefined ? {} : { scheduleMode: input.scheduleMode }),
          startDate,
          ...(input.stockMode === undefined ? {} : { stockMode: input.stockMode }),
          time,
          ...(weight === undefined ? {} : { weight }),
        },
        input.userId,
      );
      const stockLinks = links.map((link, position) => ({ ...link, position }));

      if (stockLinks.length > 0) {
        await this.stock.replaceLinks(created.id, stockLinks);
      }

      const withLinks = { ...created, stockLinks };

      // The view of a task counting from the last time done carries its open date (no mark exists yet).
      return floating ? attach(withLinks, []) : withLinks;
    });
  }

  private rotationWrite(params: {
    endDate: null | string;
    frequency: TaskFrequency;
    input: ReturnType<typeof CreateTaskSchema.parse>;
    memberIds: string[];
    mode: RoutineScheduleMode;
    routine: RoutineEntity;
    startDate: string;
  }): RoutineRotationWrite {
    const { endDate, frequency, input, memberIds, mode, routine, startDate } = params;
    const rotation = input.rotation as NonNullable<typeof input.rotation>;
    const { startPosition } = assertValid({
      familyMemberIds: memberIds,
      floating: mode === RoutineScheduleMode.FROM_LAST_DONE,
      frequencyKind: frequency.kind,
      hasAssignees: input.assigneeIds.length > 0,
      ownerType: routine.owner,
      rotation,
    });
    const anchor = anchorFor({
      clock: input.clock,
      startPosition,
      task: attach(
        {
          endDate,
          frequency,
          lastDoneBefore: input.lastDoneBefore ?? null,
          scheduleMode: mode,
          startDate,
        },
        [],
      ),
    });

    return { ...anchor, memberIds: rotation.memberIds, unit: rotation.unit };
  }
}
