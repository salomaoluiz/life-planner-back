import { z } from 'zod';

import { HistoryPeriod } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);

// Spec 182: the task history read. The clock and the time zone of the viewer come from the API layer.
export const GetTaskHistorySchema = z.strictObject({
  accessibleOwners: z.array(
    z.object({
      archived: z.boolean().optional(),
      owner: z.enum(OwnerType),
      ownerId: IdSchema,
    }),
  ),
  clock: z.object({
    minutes: z.number().int().min(0).max(1439),
    today: z.iso.date(),
  }),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  period: z.enum(HistoryPeriod).optional(),
  taskId: IdSchema,
  timeZone: z.string().min(1),
  userId: IdSchema,
});
export type GetTaskHistoryInput = z.input<typeof GetTaskHistorySchema>;
