import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  GetItemsStockSnapshotInput,
  GetItemsStockSnapshotSchema,
} from '@stock/application/dto/RoutineStockReads';
import { IStockRepository, StockSnapshot } from '@stock/domain/repository';

// Spec 186: the light read of the routine task form and the stock state of the rows: description, unit, owner, quantity (the sum
// of the lots), minimum and stored forecast, in ONE read. With `accessibleOwners` an item the user cannot read is simply absent.
export class GetItemsStockSnapshotUseCase implements UseCaseWithParams<
  GetItemsStockSnapshotInput,
  StockSnapshot[]
> {
  constructor(@Inject('IStockRepository') private readonly stockRepository: IStockRepository) {}

  async execute(params: GetItemsStockSnapshotInput): Promise<StockSnapshot[]> {
    const input = validate(GetItemsStockSnapshotSchema, params);
    const itemIds = [...new Set(input.itemIds)];

    if (itemIds.length === 0) {
      return [];
    }

    return this.stockRepository.findSnapshots(itemIds, input.accessibleOwners);
  }
}
