import { z } from 'zod';

import { ReportFilter, ReportKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const BaseShape = {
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
  kind: z.enum(ReportKind),
  // The accepted members of each family in scope (API layer).
  memberIdsByFamily: z.custom<Map<string, string[]>>((value) => value instanceof Map),
  // The names of the viewer and the members (id and name only, never an e-mail).
  names: z.custom<Map<string, string>>((value) => value instanceof Map),
  // `ALL`, `PERSONAL`, a family id or the viewer id.
  ownerId: IdSchema,
  start: z.iso.date().optional(),
  timeZone: z.string().min(1),
  userId: IdSchema,
};

// Spec 183: the summary report of a period.
export const GetRoutineReportSchema = z.strictObject(BaseShape);
export type GetRoutineReportInput = z.input<typeof GetRoutineReportSchema>;
// Spec 183: what one person did in the period (`userKey` is a user id or a former key).
export const GetRoutinePersonReportSchema = z.strictObject({
  ...BaseShape,
  filter: z.enum(ReportFilter).default(ReportFilter.ALL),
  userKey: IdSchema.max(64),
});
export type GetRoutinePersonReportInput = z.input<typeof GetRoutinePersonReportSchema>;
