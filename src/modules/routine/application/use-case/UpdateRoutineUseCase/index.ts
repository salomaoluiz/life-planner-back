import { ForbiddenException, Inject } from '@nestjs/common';

import { UpdateRoutineInput, UpdateRoutineSchema } from '@routine/application/dto/Routine';
import { seedIfNeeded } from '@routine/application/service/RoomSeed';
import {
  assertIcon,
  ensureOwnerWritable,
  loadReadableRoutine,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineEntity,
  RoutineSummaryView,
  toSummaryView,
} from '@routine/domain/entity/RoutineEntity';
import { ROUTINE_LIMITS, RoutineErrorCode, RoutineSwapResolution } from '@routine/domain/enum';
import {
  IRoutineRepository,
  IRoutineRoomRepository,
  IRoutineSwapRepository,
  RoomMoveStep,
} from '@routine/domain/repository';
import { nextPosition, planOwnerMove } from '@routine/domain/service/RoomRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Input = ReturnType<typeof UpdateRoutineSchema.parse>;

// Spec 185 FR 24: `roomsCleared` counts the rooms an owner move could not carry (the family is at the 50 room limit); 0 otherwise.
export type RoutineUpdateView = { roomsCleared: number } & RoutineSummaryView;

// Spec 173 FR 3-4, 16, 19: fields, archive / reactivate, or the move of a personal routine to a family.
export class UpdateRoutineUseCase implements UseCaseWithParams<
  UpdateRoutineInput,
  RoutineUpdateView
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
  ) {}

  private async apply(
    current: RoutineEntity,
    input: Input,
  ): Promise<{ roomsCleared: number; routine: RoutineEntity }> {
    if (input.archived !== undefined) {
      return { roomsCleared: 0, routine: await this.archive(current, input.archived) };
    }

    // Everything but reactivate needs an active routine.
    if (current.archivedAt !== null) {
      throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The routine is archived');
    }

    if (input.ownerType !== undefined && input.ownerId !== undefined) {
      return this.move(
        current,
        input.ownerType,
        input.ownerId,
        input.accessibleOwners,
        input.userId,
        input.locale,
      );
    }

    assertIcon(input.icon, input.iconCatalog);

    if (
      input.name !== undefined &&
      (await this.routines.existsRoutineName(
        current.owner,
        current.ownerId,
        input.name,
        current.id,
      ))
    ) {
      throw routineRefusal(RoutineErrorCode.ROUTINE_NAME_TAKEN, 'A routine with this name exists');
    }

    return {
      roomsCleared: 0,
      routine: await this.routines.updateRoutine(current.id, {
        color: input.color,
        description: input.description,
        icon: input.icon,
        name: input.name,
      }),
    };
  }

  private async archive(current: RoutineEntity, archived: boolean): Promise<RoutineEntity> {
    if (archived === (current.archivedAt !== null)) {
      return current;
    }

    if (archived) {
      const archivedRoutine = await this.routines.updateRoutine(current.id, {
        archivedAt: new Date(),
      });

      // Spec 177 FR 17: archiving the routine cancels the OPEN requests of its tasks; the overrides stay.
      if (current.owner === OwnerType.FAMILY) {
        await this.swaps.cancelOpenForRoutine(current.id, RoutineSwapResolution.TASK_EDITED);
      }

      return archivedRoutine;
    }

    // FR 16: reactivating checks the name rule and the limit again.
    if (await this.routines.existsRoutineName(current.owner, current.ownerId, current.name)) {
      throw routineRefusal(RoutineErrorCode.ROUTINE_NAME_TAKEN, 'A routine with this name exists');
    }

    await this.assertRoutineRoom(current.owner, current.ownerId);

    return this.routines.updateRoutine(current.id, { archivedAt: null });
  }

  private async assertRoutineRoom(owner: OwnerType, ownerId: string): Promise<void> {
    if ((await this.routines.countActiveRoutines(owner, ownerId)) >= ROUTINE_LIMITS.routines) {
      throw routineRefusal(RoutineErrorCode.ROUTINE_LIMIT, 'Too many routines');
    }
  }

  async execute(params: UpdateRoutineInput): Promise<RoutineUpdateView> {
    const input = validate(UpdateRoutineSchema, params);

    return withRoutineErrors(async () => {
      const current = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);

      ensureOwnerWritable(input.accessibleOwners, current);

      const { roomsCleared, routine: updated } = await this.apply(current, input);

      return {
        ...toSummaryView(
          updated,
          await this.routines.findSummary(updated.id),
          input.accessibleOwners,
        ),
        roomsCleared,
      };
    });
  }

  private async move(
    current: RoutineEntity,
    ownerType: OwnerType,
    ownerId: string,
    accessibleOwners: OwnerAccess[],
    userId: string,
    locale?: string,
  ): Promise<{ roomsCleared: number; routine: RoutineEntity }> {
    if (current.owner !== OwnerType.USER || ownerType !== OwnerType.FAMILY) {
      throw routineRefusal(
        RoutineErrorCode.ROUTINE_OWNER_CHANGE_NOT_ALLOWED,
        'Only a personal routine can move to a family',
      );
    }

    const target = { owner: ownerType, ownerId };

    if (!hasOwnerAccess(accessibleOwners, target)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(accessibleOwners, target);

    if (await this.routines.existsRoutineName(ownerType, ownerId, current.name)) {
      throw routineRefusal(RoutineErrorCode.ROUTINE_NAME_TAKEN, 'A routine with this name exists');
    }

    await this.assertRoutineRoom(ownerType, ownerId);

    const { cleared, steps } = await this.roomSteps(current, ownerId, locale);
    const routine = await this.routines.moveRoutine(
      current.id,
      ownerType,
      ownerId,
      userId,
      ...(steps.length === 0 ? [] : [steps]),
    );

    return { roomsCleared: cleared, routine };
  }

  // Spec 185 FR 24: the rooms the tasks use follow the routine: a room the family has under the same name key is reused, the others are
  // created (the family is seeded first, else its first read would collide with them) until the family reaches the limit. The writes
  // run inside `moveRoutine`, in the same transaction as the move.
  private async roomSteps(
    current: RoutineEntity,
    familyId: string,
    locale?: string,
  ): Promise<{ cleared: number; steps: RoomMoveStep[] }> {
    const tasks = await this.routines.findTasksByRoutine(current.id, ROUTINE_LIMITS.tasks);
    const usedRoomIds = [
      ...new Set(tasks.flatMap((task) => (task.roomId === null ? [] : [task.roomId]))),
    ];

    if (usedRoomIds.length === 0) {
      return { cleared: 0, steps: [] };
    }

    const seeded = await seedIfNeeded(this.rooms, OwnerType.FAMILY, familyId, locale);
    const familyRooms = seeded ?? (await this.rooms.list(OwnerType.FAMILY, familyId));
    const personalRooms = await this.rooms.list(current.owner, current.ownerId);
    const plan = planOwnerMove({ familyRooms, personalRooms, usedRoomIds });
    let position = nextPosition(familyRooms);
    const steps: RoomMoveStep[] = [];

    for (const [fromRoomId, entry] of plan.map) {
      if ('familyRoomId' in entry) {
        steps.push({ fromRoomId, to: { kind: 'EXISTING', roomId: entry.familyRoomId } });
      } else if ('create' in entry) {
        steps.push({ fromRoomId, to: { kind: 'CREATE', room: { ...entry.create, position } } });
        position += 1;
      } else {
        steps.push({ fromRoomId, to: { kind: 'CLEAR' } });
      }
    }

    return { cleared: plan.cleared, steps };
  }
}
