import { Inject } from '@nestjs/common';

import { RemoveStockLinksInput, RemoveStockLinksSchema } from '@routine/application/dto/Stock';
import { IRoutineStockRepository, RoutineStockRemoval } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 186 FR 23: an item that changes owner loses the links of the tasks whose routine belongs to another owner (the links of the
// routines of the new owner stay). Runs in the caller's transaction.
export class RemoveStockLinksUseCase implements UseCaseWithParams<
  RemoveStockLinksInput,
  { removed: RoutineStockRemoval[] }
> {
  constructor(@Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository) {}

  async execute(params: RemoveStockLinksInput): Promise<{ removed: RoutineStockRemoval[] }> {
    const input = validate(RemoveStockLinksSchema, params);

    return {
      removed: await this.stock.deleteLinksByItemAndOwnerMismatch(
        input.itemId,
        input.owner,
        input.ownerId,
      ),
    };
  }
}
