import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  FindItemsByNameKeysInput,
  FindItemsByNameKeysSchema,
} from '@stock/application/dto/RoutineStockReads';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import { IStockRepository } from '@stock/domain/repository';

// Spec 186 FR 24: the items of an owner that carry one of the names, compared without case, accents or edge spaces (the key of
// the 173 name rules). The routine owner move uses it to relink its tasks.
export class FindItemsByNameKeysUseCase implements UseCaseWithParams<
  FindItemsByNameKeysInput,
  { description: string; id: string; unit: StockUnits }[]
> {
  constructor(@Inject('IStockRepository') private readonly stockRepository: IStockRepository) {}

  async execute(
    params: FindItemsByNameKeysInput,
  ): Promise<{ description: string; id: string; unit: StockUnits }[]> {
    const input = validate(FindItemsByNameKeysSchema, params);

    return this.stockRepository.findByNameKeys(input.owner, input.ownerId, input.names);
  }
}
