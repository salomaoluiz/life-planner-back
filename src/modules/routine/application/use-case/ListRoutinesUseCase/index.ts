import { ForbiddenException, Inject } from '@nestjs/common';

import { ListRoutinesInput, ListRoutinesSchema } from '@routine/application/dto/Routine';
import {
  RoutineCounts,
  RoutineSummaryView,
  toSummaryView,
} from '@routine/domain/entity/RoutineEntity';
import { IRoutineRepository } from '@routine/domain/repository';
import { decodeRoutineCursor, encodeRoutineCursor } from '@routine/domain/service/RoutineCursor';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface RoutinesPage {
  counts: RoutineCounts;
  items: RoutineSummaryView[];
  nextCursor: null | string;
}

export const ROUTINES_PAGE_SIZE = 50;

// FR 20-22: keyset pages of 50; `counts` follow the same owner filter.
export class ListRoutinesUseCase implements UseCaseWithParams<ListRoutinesInput, RoutinesPage> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: ListRoutinesInput): Promise<RoutinesPage> {
    const input = validate(ListRoutinesSchema, params);
    const owners = input.ownerId
      ? input.accessibleOwners.filter((access) => access.ownerId === input.ownerId)
      : input.accessibleOwners;

    if (input.ownerId && owners.length === 0) {
      throw new ForbiddenException('You cannot read this owner');
    }

    const rows = await this.routines.listPage({
      archived: input.archived,
      cursor: input.cursor ? decodeRoutineCursor(input.cursor) : null,
      limit: ROUTINES_PAGE_SIZE + 1,
      owners,
    });
    const page = rows.slice(0, ROUTINES_PAGE_SIZE);
    const last = page[page.length - 1];

    return {
      counts: await this.routines.countByOwners(owners),
      items: page.map((row) =>
        toSummaryView(
          row.routine,
          { assigneeIds: row.assigneeIds, taskCount: row.taskCount, taskPreview: row.taskPreview },
          input.accessibleOwners,
        ),
      ),
      nextCursor:
        rows.length > ROUTINES_PAGE_SIZE && last
          ? encodeRoutineCursor({ id: last.routine.id, key: last.sortKey })
          : null,
    };
  }
}
