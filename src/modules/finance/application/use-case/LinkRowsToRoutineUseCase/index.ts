import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { LinkRowsToRoutineInput } from '@finance/application/dto/RoutineLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { RoutineGroupRef } from '@finance/domain/entity/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { linkRefusal } from '@finance/domain/service/RoutineLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface LinkRowsToRoutineResult {
  linked: number;
  moved: number;
}

// Spec 187 rules 2, 5 and 13: every group is checked, then all of them are linked in ONE transaction (rows of the group
// included); one refused group refuses the whole request, listing every reason. A group of another routine moves.
export class LinkRowsToRoutineUseCase implements UseCaseWithParams<
  LinkRowsToRoutineInput,
  LinkRowsToRoutineResult
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: LinkRowsToRoutineInput): Promise<LinkRowsToRoutineResult> {
    const target = { owner: params.routine.ownerType, ownerId: params.routine.ownerId };

    ensureOwnerWritable(params.accessibleOwners, target);

    const unique = new Map<string, RoutineGroupRef>();

    for (const item of params.items) {
      unique.set(`${item.groupType}:${item.groupId}`, {
        groupId: item.groupId,
        groupType: item.groupType,
      });
    }

    const refs = [...unique.values()];
    const groups = await this.routineRepository.findGroups(refs);

    if (groups.length !== refs.length) {
      throw new NotFoundException();
    }

    const actor = { userId: params.actorUserId };
    const refused = groups.flatMap((group) => {
      const reason = linkRefusal(target, actor, group);

      return reason ? [{ groupId: group.groupId, reason }] : [];
    });

    if (refused.length > 0) {
      throw new UnprocessableEntityException({
        code: 'ROUTINE_LINK_NOT_ALLOWED',
        items: refused,
        message: 'Some transactions cannot be linked to this routine',
        statusCode: 422,
      });
    }

    return this.routineRepository.linkGroups(params.routine.id, params.taskId, refs);
  }
}
