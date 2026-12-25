import { Inject } from '@nestjs/common';

import { CountStockLinksInput, CountStockLinksSchema } from '@routine/application/dto/Stock';
import { IRoutineStockRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 186 FR 20: how many active tasks of active routines take each item out (items without links are absent from the map).
export class CountStockLinksByItemsUseCase implements UseCaseWithParams<
  CountStockLinksInput,
  Map<string, number>
> {
  constructor(@Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository) {}

  async execute(params: CountStockLinksInput): Promise<Map<string, number>> {
    const input = validate(CountStockLinksSchema, params);

    return this.stock.countByItems(input.itemIds);
  }
}
