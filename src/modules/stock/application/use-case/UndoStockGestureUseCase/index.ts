import { ConflictException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UndoStockGestureInput, UndoStockGestureSchema } from '@stock/application/dto/StockGesture';
import { reverseGesture } from '@stock/application/service/GestureChange';
import {
  loadCatalogLookup,
  StockItemView,
  todayUtc,
  toStockItemView,
} from '@stock/application/service/StockView';
import { StockMovementReasons } from '@stock/domain/entity/StockMovementEntity';
import { IStockCatalogRepository, IStockRepository } from '@stock/domain/repository';

export const ROUTINE_UNDO_REFUSAL = 'Undo the routine mark instead';

// Spec 117 FR 8/26 (spec 186: a gesture of routine movements is refused with a 409): deletes the movements of one gesture and restores the lots exactly.
export class UndoStockGestureUseCase implements UseCaseWithParams<
  UndoStockGestureInput,
  StockItemView
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
    @Inject('IStockCatalogRepository')
    private readonly catalogRepository: IStockCatalogRepository,
  ) {}

  async execute(params: UndoStockGestureInput): Promise<StockItemView> {
    const input = validate(UndoStockGestureSchema, params);
    const now = input.now ?? new Date();
    const result = await this.stockRepository.applyGestureChange(
      input.gestureId,
      input.userId,
      (context) => {
        // Spec 186 FR 16: a routine consumption is undone by undoing the mark (checked before the window).
        if (
          context.movements.some((movement) => movement.reason === StockMovementReasons.ROUTINE)
        ) {
          throw new ConflictException(ROUTINE_UNDO_REFUSAL);
        }

        return { create: [], ...reverseGesture(context, input.accessibleOwners, now) };
      },
    );

    if (!result) {
      throw new NotFoundException();
    }

    return toStockItemView(
      result.item,
      todayUtc(),
      await loadCatalogLookup(this.catalogRepository, [result.item]),
    );
  }
}
