import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  OptionalTodaySchema,
  PositiveQuantitySchema,
  UnitSchema,
} from '@stock/application/dto/StockCommon';
import { StockUnits } from '@stock/domain/entity/StockEntity';

// Spec 186: the consumption of one routine mark. `linkUnit` is the unit stored on the link: a different item unit pauses it.
export const ConsumeForRoutineMarkSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  gestureId: z.uuid(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        linkUnit: UnitSchema,
        quantity: PositiveQuantitySchema,
      }),
    )
    .min(1)
    .max(5),
  routineMarkId: z.string().min(1),
  routineTaskId: z.string().min(1),
  today: OptionalTodaySchema,
  userId: z.string().min(1),
});
export const RevertRoutineConsumptionSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  gestureId: z.uuid(),
});

export type ConsumeForRoutineMarkInput = z.input<typeof ConsumeForRoutineMarkSchema>;
// One answer per requested item, in the request order. `skipped` is set when nothing was taken out of the item.
export interface ConsumeForRoutineMarkOutput {
  results: RoutineConsumptionResult[];
}
export type RevertRoutineConsumptionInput = z.input<typeof RevertRoutineConsumptionSchema>;
export interface RevertRoutineConsumptionOutput {
  restored: { description: string; itemId: string; quantity: number; unit: StockUnits }[];
}
export interface RoutineConsumptionResult {
  consumed: number;
  description: string;
  fromExpiredLot: boolean;
  itemId: string;
  outOfStock: boolean;
  remaining: number;
  requested: number;
  skipped?: 'MISSING' | 'PAUSED';
  unit: StockUnits;
}
