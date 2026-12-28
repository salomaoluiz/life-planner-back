import { Injectable } from '@nestjs/common';

import { TransactionLookups } from '@api/finance/v1/dto/transaction.dto';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { GetRoutineLookupsUseCase } from '@routine/application/use-case/GetRoutineLookupsUseCase';

// Spec 187 rule 20: adds `lookups.routines` and `lookups.routineTasks` for the rows linked to a routine. One extra read, and
// only when a row has a `routineId`; a routine the caller cannot read is left out (the row shows no chip).
@Injectable()
export class RoutineLookupsService {
  constructor(private readonly getRoutineLookupsUseCase: GetRoutineLookupsUseCase) {}

  async attach(
    accessibleOwners: OwnerAccess[],
    rows: TransactionEntity[],
    lookups: TransactionLookups,
  ): Promise<TransactionLookups> {
    const routineIds = unique(rows.map((row) => row.routineId));

    if (routineIds.length === 0) {
      return lookups;
    }

    const found = await this.getRoutineLookupsUseCase.execute({
      accessibleOwners,
      routineIds,
      taskIds: unique(rows.map((row) => row.routineTaskId)),
    });

    return {
      ...lookups,
      routines: Object.fromEntries(
        found.routines.map((routine) => [
          routine.id,
          { color: routine.color, icon: routine.icon, id: routine.id, name: routine.name },
        ]),
      ),
      routineTasks: Object.fromEntries(
        found.tasks.map((task) => [task.id, { id: task.id, name: task.name }]),
      ),
    };
  }
}

function unique(ids: (null | string)[]): string[] {
  return [...new Set(ids.filter((id): id is string => id !== null))];
}
