import { ForbiddenException, Inject } from '@nestjs/common';

import { UpdateRoutineInput, UpdateRoutineSchema } from '@routine/application/dto/Routine';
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
import { IRoutineRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Input = ReturnType<typeof UpdateRoutineSchema.parse>;

// Spec 173 FR 3-4, 16, 19: fields, archive / reactivate, or the move of a personal routine to a family.
export class UpdateRoutineUseCase implements UseCaseWithParams<
  UpdateRoutineInput,
  RoutineSummaryView
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  private async apply(current: RoutineEntity, input: Input): Promise<RoutineEntity> {
    if (input.archived !== undefined) {
      return this.archive(current, input.archived);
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

    return this.routines.updateRoutine(current.id, {
      color: input.color,
      description: input.description,
      icon: input.icon,
      name: input.name,
    });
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

  async execute(params: UpdateRoutineInput): Promise<RoutineSummaryView> {
    const input = validate(UpdateRoutineSchema, params);

    return withRoutineErrors(async () => {
      const current = await loadReadableRoutine(this.routines, input.accessibleOwners, input.id);

      ensureOwnerWritable(input.accessibleOwners, current);

      const updated = await this.apply(current, input);

      return toSummaryView(
        updated,
        await this.routines.findSummary(updated.id),
        input.accessibleOwners,
      );
    });
  }

  private async move(
    current: RoutineEntity,
    ownerType: OwnerType,
    ownerId: string,
    accessibleOwners: OwnerAccess[],
    userId: string,
  ): Promise<RoutineEntity> {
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

    return this.routines.moveRoutine(current.id, ownerType, ownerId, userId);
  }
}
