import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ConsumeForRoutineMarkInput,
  ConsumeForRoutineMarkOutput,
  ConsumeForRoutineMarkSchema,
  RoutineConsumptionResult,
} from '@stock/application/dto/RoutineConsumption';
import { ensureOwnerWritable } from '@stock/application/service/OwnerWritable';
import { hasOwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { IStockRepository, RoutineConsumeOperation } from '@stock/domain/repository';
import { plan } from '@stock/domain/service/RoutineConsumePlan';
import { fromMilli, toMilli } from '@stock/domain/service/StockQuantity';
import { todayUtc } from '@stock/domain/service/Today';

function total(lots: { quantity: number }[]): number {
  return fromMilli(lots.reduce((sum, lot) => sum + toMilli(lot.quantity), 0));
}

// Spec 186 FR 11-13: takes the quantities of a routine mark out of the stock, inside the caller's transaction (the repository joins
// it). Never refuses for lack of stock: it takes what exists and says so. An item that is gone (MISSING) or whose unit changed
// since the link was saved (PAUSED) is left alone. A refusal of access throws and rolls the mark back.
export class ConsumeForRoutineMarkUseCase implements UseCaseWithParams<
  ConsumeForRoutineMarkInput,
  ConsumeForRoutineMarkOutput
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
  ) {}

  async execute(params: ConsumeForRoutineMarkInput): Promise<ConsumeForRoutineMarkOutput> {
    const input = validate(ConsumeForRoutineMarkSchema, params);
    const today = input.today ?? todayUtc();
    const results: RoutineConsumptionResult[] = [];

    await this.stockRepository.applyRoutineConsumption({
      gestureId: input.gestureId,
      itemIds: input.items.map((entry) => entry.itemId),
      planner: (items) => {
        const operations: RoutineConsumeOperation[] = [];

        results.length = 0;

        for (const entry of input.items) {
          const item = items.find((candidate) => candidate.id === entry.itemId);

          if (!item) {
            results.push({
              consumed: 0,
              description: '',
              fromExpiredLot: false,
              itemId: entry.itemId,
              outOfStock: false,
              remaining: 0,
              requested: entry.quantity,
              skipped: 'MISSING',
              unit: entry.linkUnit,
            });
            continue;
          }

          if (!hasOwnerAccess(input.accessibleOwners, item)) {
            throw new NotFoundException();
          }

          ensureOwnerWritable(input.accessibleOwners, item);

          const available = total(item.lots);
          const base = {
            description: item.description,
            itemId: item.id,
            requested: entry.quantity,
            unit: item.unit,
          };

          if (entry.linkUnit !== item.unit) {
            results.push({
              ...base,
              consumed: 0,
              fromExpiredLot: false,
              outOfStock: available <= 0,
              remaining: available,
              skipped: 'PAUSED',
            });
            continue;
          }

          const consumption = plan(item.lots, entry.quantity, item, today);
          const remaining = fromMilli(toMilli(available) - toMilli(consumption.consumed));

          // One step per lot, so a lot keeps its quantity minus the step.
          for (const step of consumption.steps) {
            for (const lot of item.lots.filter((candidate) => candidate.id === step.lotId)) {
              operations.push({
                itemId: item.id,
                lotId: step.lotId,
                newLotQuantity: fromMilli(toMilli(lot.quantity) - toMilli(step.quantity)),
                quantity: step.quantity,
              });
            }
          }

          results.push({
            ...base,
            consumed: consumption.consumed,
            fromExpiredLot: consumption.steps.some((step) => step.expired),
            outOfStock: remaining <= 0,
            remaining,
          });
        }

        return operations;
      },
      routineMarkId: input.routineMarkId,
      routineTaskId: input.routineTaskId,
      userId: input.userId,
    });

    return { results };
  }
}
