import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const IdsSchema = z.array(IdSchema).max(500);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);

// Spec 186: the stock side asks what the routines say about its items and marks (labels, never e-mails or creator ids).
export const GetRoutineStockLabelsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  itemIds: IdsSchema.optional(),
  markIds: IdsSchema.optional(),
});
export type GetRoutineStockLabelsInput = z.input<typeof GetRoutineStockLabelsSchema>;
// The scheduled demand of tasks (the sources always include every requested id so a removed task clears its rows).
export const GetTasksStockDemandsSchema = z.object({
  taskIds: IdsSchema,
  today: z.iso.date(),
});
export type GetTasksStockDemandsInput = z.input<typeof GetTasksStockDemandsSchema>;
export const CountStockLinksSchema = z.object({ itemIds: IdsSchema });
export type CountStockLinksInput = z.input<typeof CountStockLinksSchema>;
export const RemoveStockLinksSchema = z.object({
  itemId: IdSchema,
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
export type RemoveStockLinksInput = z.input<typeof RemoveStockLinksSchema>;
export const RelinkStockItemsSchema = z.object({
  describeItems: z.custom<(itemIds: string[]) => Promise<Map<string, string>>>(
    (value) => typeof value === 'function',
  ),
  findCandidates: z.custom<
    (
      names: string[],
      owner: { owner: OwnerType; ownerId: string },
    ) => Promise<{ description: string; id: string; unit: string }[]>
  >((value) => typeof value === 'function'),
  routineId: IdSchema,
  targetOwner: z.object({ owner: z.enum(OwnerType), ownerId: IdSchema }),
});
export type RelinkStockItemsInput = z.input<typeof RelinkStockItemsSchema>;
