import { ForbiddenException } from '@nestjs/common';

import {
  assertIcon,
  ensureOwnerWritable,
  routineRefusal,
} from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  ROUTINE_DEFAULT_COLOR,
  ROUTINE_DEFAULT_ICON,
  ROUTINE_LIMITS,
  RoutineErrorCode,
} from '@routine/domain/enum';
import { IRoutineRepository, RoutineWrite } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 173 FR 1-4 and spec 184: the ONE creation path of a routine. The checks and defaults of `CreateRoutineUseCase`, in the same
// order, shared with `CreateRoutineWithTasksUseCase` so a routine made from a template obeys exactly the same rules.
export async function prepareRoutineCreate(params: {
  accessibleOwners: OwnerAccess[];
  color?: string;
  description?: null | string;
  icon?: string;
  iconCatalog?: string[];
  name: string;
  ownerId: string;
  ownerType: OwnerType;
  routines: IRoutineRepository;
  userId: string;
}): Promise<RoutineWrite> {
  const { accessibleOwners, routines } = params;
  const owner = { owner: params.ownerType, ownerId: params.ownerId };

  if (!hasOwnerAccess(accessibleOwners, owner)) {
    throw new ForbiddenException('You cannot write to this owner');
  }

  ensureOwnerWritable(accessibleOwners, owner);
  assertIcon(params.icon, params.iconCatalog);

  if (await routines.existsRoutineName(owner.owner, owner.ownerId, params.name)) {
    throw routineRefusal(RoutineErrorCode.ROUTINE_NAME_TAKEN, 'A routine with this name exists');
  }

  if ((await routines.countActiveRoutines(owner.owner, owner.ownerId)) >= ROUTINE_LIMITS.routines) {
    throw routineRefusal(RoutineErrorCode.ROUTINE_LIMIT, 'Too many routines');
  }

  return {
    color: params.color ?? ROUTINE_DEFAULT_COLOR,
    description: params.description ?? null,
    icon: params.icon ?? ROUTINE_DEFAULT_ICON,
    name: params.name,
    owner: params.ownerType,
    ownerId: params.ownerId,
  };
}
