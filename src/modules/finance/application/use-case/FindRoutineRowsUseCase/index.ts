import { Inject } from '@nestjs/common';

import { FindRoutineRowsInput } from '@finance/application/dto/RoutineLink';
import { RoutineExpenseItem } from '@finance/domain/entity/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { canOpenRow, canUnlinkRow, hasHappened } from '@finance/domain/service/RoutineLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const ROUTINE_ROWS_PAGE_SIZE = 30;

export interface FindRoutineRowsResult {
  items: RoutineExpenseItem[];
  nextCursor: null | string;
}

// Spec 187 FR 14: the rows of one month linked to the routine, date then id ascending, one keyset page of 30. A split is
// listed as its parts. Another member's personal row never exposes its source name; the payer is resolved by the API.
export class FindRoutineRowsUseCase implements UseCaseWithParams<
  FindRoutineRowsInput,
  FindRoutineRowsResult
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: FindRoutineRowsInput): Promise<FindRoutineRowsResult> {
    const found = await this.routineRepository.findRowsPage({
      cursor: params.cursor,
      limit: ROUTINE_ROWS_PAGE_SIZE,
      month: params.month,
      routineId: params.routine.id,
    });
    const page = found.slice(0, ROUTINE_ROWS_PAGE_SIZE);
    const last = page[page.length - 1];
    const actor = { userId: params.actorUserId };
    const readable = params.readable ?? params.accessibleOwners;
    const items = page.map((row): RoutineExpenseItem => {
      const canOpen = canOpenRow(actor, readable, row);
      const { sourceName, ...rest } = row;

      return {
        ...rest,
        canOpen,
        canRemove: !params.routine.archived && canUnlinkRow(actor, row),
        ...(row.owner === OwnerType.USER ? { payerId: row.ownerId } : {}),
        personal: row.owner === OwnerType.USER,
        planned: !hasHappened({ ...row, today: params.today }),
        ...(canOpen && sourceName ? { sourceName } : {}),
      };
    });

    return {
      items,
      nextCursor: found.length > ROUTINE_ROWS_PAGE_SIZE && last ? `${last.date}|${last.id}` : null,
    };
  }
}
