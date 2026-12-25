import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  RevertRoutineConsumptionInput,
  RevertRoutineConsumptionOutput,
  RevertRoutineConsumptionSchema,
} from '@stock/application/dto/RoutineConsumption';
import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import { hasOwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { IStockRepository } from '@stock/domain/repository';
import { fromMilli, toMilli } from '@stock/domain/service/StockQuantity';

// Spec 186 FR 14/15: puts back what a routine gesture took, whoever did it (the gesture is the key, not the user), with no time
// window and no "later movement" rule. Idempotent: a gesture with no movements restores nothing.
export class RevertRoutineConsumptionUseCase implements UseCaseWithParams<
  RevertRoutineConsumptionInput,
  RevertRoutineConsumptionOutput
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
  ) {}

  async execute(params: RevertRoutineConsumptionInput): Promise<RevertRoutineConsumptionOutput> {
    const input = validate(RevertRoutineConsumptionSchema, params);
    const result = await this.stockRepository.revertRoutineGesture(input.gestureId, (items) => {
      for (const item of items) {
        if (!hasOwnerAccess(input.accessibleOwners, item)) {
          throw new NotFoundException();
        }

        ensureOwnerWritable(input.accessibleOwners, item);
      }
    });
    const perItem = new Map<string, number>();

    for (const entry of result.restored) {
      perItem.set(entry.itemId, (perItem.get(entry.itemId) ?? 0) + toMilli(entry.quantity));
    }

    return {
      restored: [...perItem].flatMap(([itemId, milli]) => {
        const item = result.items.find((candidate) => candidate.id === itemId);

        return item
          ? [
              {
                description: item.description,
                itemId,
                quantity: fromMilli(milli),
                unit: item.unit,
              },
            ]
          : [];
      }),
    };
  }
}
