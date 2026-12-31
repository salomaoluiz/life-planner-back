import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

import { RoutineLinkBaseInput } from '@finance/application/dto/RoutineLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { canUnlinkRow } from '@finance/domain/service/RoutineLinkRules';

// The checks shared by unlink and task change (spec 187 rules 12-13): the row is linked to THIS routine (404), its
// payer rules allow the change (403) and a row of a plan or a series says how far the change goes (400). Returns the
// scope to apply; single rows and splits act whole.
export async function resolveLinkedRowScope(
  repository: IFinanceRoutineRepository,
  params: { rowId: string; scope?: RoutineUnlinkScope } & RoutineLinkBaseInput,
): Promise<RoutineUnlinkScope> {
  ensureOwnerWritable(params.accessibleOwners, {
    owner: params.routine.ownerType,
    ownerId: params.routine.ownerId,
  });

  const row = await repository.findRowById(params.routine.id, params.rowId);

  if (!row) {
    throw new NotFoundException();
  }

  if (!canUnlinkRow({ userId: params.actorUserId }, row)) {
    throw new ForbiddenException();
  }

  const inGroup =
    row.splitId === null && (row.installmentPlanId !== null || row.recurrenceId !== null);

  if (inGroup && params.scope === undefined) {
    throw new BadRequestException('scope is required for a row of an installment plan or a series');
  }

  return params.scope ?? RoutineUnlinkScope.ALL;
}
