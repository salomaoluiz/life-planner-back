import { z } from 'zod';

import { AccessibleOwnersSchema, IdSchema } from '@routine/application/dto/Routine';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 187: the routine the finance links point at, read by the API service before it calls finance.
export const AssertRoutineLinkableSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  taskId: IdSchema.optional(),
  write: z.boolean(),
});
export type AssertRoutineLinkableInput = z.input<typeof AssertRoutineLinkableSchema>;
export interface LinkableRoutine {
  routine: { archived: boolean; id: string; name: string; ownerId: string; ownerType: OwnerType };
  // The task that was checked (null when none was asked for).
  taskId: null | string;
  tasks: { archived: boolean; id: string; name: string }[];
}

export const GetRoutineLookupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  routineIds: z.array(IdSchema),
  taskIds: z.array(IdSchema),
});
export type GetRoutineLookupsInput = z.input<typeof GetRoutineLookupsSchema>;
export interface RoutineLookups {
  routines: { color: string; icon: string; id: string; name: string }[];
  tasks: { id: string; name: string }[];
}
