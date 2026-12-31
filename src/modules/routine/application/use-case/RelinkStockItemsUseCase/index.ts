import { Inject } from '@nestjs/common';

import { RelinkStockItemsInput, RelinkStockItemsSchema } from '@routine/application/dto/Stock';
import { ROUTINE_LIMITS } from '@routine/domain/enum';
import { IRoutineRepository, IRoutineStockRepository } from '@routine/domain/repository';
import { plan } from '@routine/domain/service/StockRelinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const ARCHIVED_TASKS_LIMIT = 50;

// Spec 186 FR 24: after a routine moves to another owner, each link follows the item with the same name key and unit in the new owner;
// the others are cleared and listed. Runs in the caller's transaction, after the move. The module imports no other: the item names and the
// candidates of the new owner come through closures the API layer builds over the stock module.
export class RelinkStockItemsUseCase implements UseCaseWithParams<
  RelinkStockItemsInput,
  { cleared: { itemName: string; taskId: string; taskName: string }[] }
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository,
  ) {}

  async execute(
    params: RelinkStockItemsInput,
  ): Promise<{ cleared: { itemName: string; taskId: string; taskName: string }[] }> {
    const input = validate(RelinkStockItemsSchema, params);
    const links = await this.linksOf(input.routineId);

    if (links.length === 0) {
      return { cleared: [] };
    }

    const itemNames = await input.describeItems([...new Set(links.map((link) => link.itemId))]);
    const names = [...new Set(links.flatMap((link) => itemNames.get(link.itemId) ?? []))];
    const candidates =
      names.length === 0 ? [] : await input.findCandidates(names, input.targetOwner);
    const result = plan({ candidates, itemNames, links });
    const units = new Map(links.map((link) => [`${link.taskId}:${link.itemId}`, link.unit]));
    const moved = new Set(result.moves.map((move) => `${move.taskId}:${move.fromItemId}`));

    if (result.moves.length > 0) {
      // A link only follows an item of the same unit, so the unit stays.
      await this.stock.moveLinks(
        result.moves.flatMap((move) => {
          const unit = units.get(`${move.taskId}:${move.fromItemId}`);

          return unit === undefined ? [] : [{ ...move, unit }];
        }),
      );
    }

    const dropped = links.filter((link) => !moved.has(`${link.taskId}:${link.itemId}`));

    if (dropped.length > 0) {
      await this.stock.deleteLinks(
        dropped.map((link) => ({ itemId: link.itemId, taskId: link.taskId })),
      );
    }

    return { cleared: result.cleared };
  }

  // The links of every task of the routine, archived ones included (a reactivated task must not keep an item of the old owner).
  private async linksOf(routineId: string): Promise<
    {
      itemId: string;
      quantity: number;
      taskId: string;
      taskName: string;
      unit: 'kilogram' | 'liter' | 'unit';
    }[]
  > {
    const active = await this.routines.findTasksByRoutine(routineId, ROUTINE_LIMITS.tasks);
    const archived = await this.routines.findArchivedTasks(routineId, ARCHIVED_TASKS_LIMIT);
    const names = new Map([...active, ...archived].map((task) => [task.id, task.name]));
    const activeLinks = active.flatMap((task) =>
      task.stockLinks.map((link) => ({ ...link, taskId: task.id })),
    );
    const archivedLinks =
      archived.length === 0 ? [] : await this.stock.findTaskLinks(archived.map((task) => task.id));

    return [...activeLinks, ...archivedLinks].map((link) => ({
      itemId: link.itemId,
      quantity: link.quantity,
      taskId: link.taskId,
      taskName: names.get(link.taskId) ?? '',
      unit: link.unit,
    }));
  }
}
