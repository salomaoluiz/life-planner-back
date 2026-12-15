import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { SettlementSummaryOutputSchema } from '@api/travel/v1/dto/settlement.dto';
import {
  MAX_BULK_TARGETS,
  MAX_SPLIT_GROUPS,
  TripShareDefaultRule,
  TripShareMode,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';

const DaySchema = z.iso.date();
const KeySchema = z.string().min(1).max(80);
const TargetSchema = z.strictObject({
  id: z.string().min(1).max(64),
  kind: z.enum(TripShareTargetKind),
});
const PersonInputSchema = z.strictObject({
  amount: z.number().int().min(0).optional(),
  travelerId: z.uuid(),
  weight: z.number().min(0.1).max(99.9).optional(),
});
const ShareInputSchema = z.strictObject({
  mode: z.enum(TripShareMode),
  people: z.array(PersonInputSchema).max(50),
});

// Spec 159 section 7: bodies and queries.
export const SplitQuerySchema = z.object({
  summary: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export const SplitItemsQuerySchema = z.object({
  cursor: z.string().max(120).optional(),
  state: z.enum(['ALL', 'GUEST', 'OURS', 'SHARED', 'UNDECIDED']).default('ALL'),
});
export const SplitSettingsBodySchema = z.strictObject({
  defaultRule: z.enum(TripShareDefaultRule),
  enabled: z.boolean(),
});
export const SplitGroupsBodySchema = z.strictObject({
  groups: z
    .array(
      z.strictObject({
        id: z.uuid().optional(),
        name: z.string().max(60).optional(),
        travelerIds: z.array(z.uuid()).min(2).max(50),
      }),
    )
    .max(MAX_SPLIT_GROUPS),
});
export const SetShareBodySchema = z
  .strictObject({
    mode: z.enum(TripShareMode).optional(),
    people: z.array(PersonInputSchema).max(50).optional(),
    state: z.enum(TripShareState),
    target: TargetSchema,
  })
  .refine((body) => body.state === TripShareState.SHARED || (!body.mode && !body.people), {
    message: 'OURS takes no mode or people',
  });
export const DeleteShareQuerySchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(TripShareTargetKind),
});
export const BulkSharesBodySchema = z
  .strictObject({
    action: z.enum(['EQUAL_ALL', 'OURS', 'UNDECIDED']),
    filter: z.literal('UNDECIDED').optional(),
    targets: z.array(TargetSchema).max(MAX_BULK_TARGETS).optional(),
  })
  .refine((body) => (body.targets === undefined) !== (body.filter === undefined), {
    message: 'Send either targets or filter',
  });
const GuestFieldsSchema = {
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  categoryId: z.uuid().nullable().optional(),
  currency: z.string().length(3).toUpperCase(),
  date: DaySchema,
  description: z.string().trim().min(1).max(200),
  fxRate: z
    .string()
    .regex(/^\d{1,6}(\.\d{1,6})?$/)
    .optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  paidByTravelerId: z.uuid(),
};
export const CreateGuestExpenseBodySchema = z.strictObject({
  ...GuestFieldsSchema,
  share: ShareInputSchema,
});
export const UpdateGuestExpenseBodySchema = z
  .strictObject({
    ...Object.fromEntries(
      Object.entries(GuestFieldsSchema).map(([key, schema]) => [key, schema.optional()]),
    ),
    share: ShareInputSchema.optional(),
  } as { [K in keyof typeof GuestFieldsSchema]: z.ZodOptional<(typeof GuestFieldsSchema)[K]> } & {
    share: z.ZodOptional<typeof ShareInputSchema>;
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field' });

const PersonOutputSchema = z.strictObject({
  amount: z.number().int().nullable(),
  part: z.number().int(),
  travelerId: z.string(),
  weight: z.number().nullable(),
});
const GroupOutputSchema = z.strictObject({
  key: KeySchema,
  name: z.string().nullable(),
  net: z.number().int(),
  paid: z.number().int(),
  paidOut: z.number().int(),
  received: z.number().int(),
  settled: z.boolean(),
  share: z.number().int(),
  splitNet: z.number().int(),
  travelerIds: z.array(z.string()),
});
const ItemOutputSchema = z.strictObject({
  amount: z.number().int().optional(),
  amountBrl: z.number().int(),
  amountsAdjusted: z.boolean(),
  categoryId: z.string().nullable(),
  currency: z.string().optional(),
  date: DaySchema,
  description: z.string(),
  estimated: z.boolean(),
  fxRate: z.string().nullable().optional(),
  mode: z.enum(TripShareMode).nullable(),
  ourShare: z.number().int(),
  paidByTravelerId: z.string().optional(),
  parts: z.strictObject({ shared: z.number().int(), total: z.number().int() }).nullable(),
  payer: KeySchema,
  people: z.array(PersonOutputSchema),
  projected: z.boolean(),
  state: z.enum(['OURS', 'SHARED', 'UNDECIDED']),
  target: TargetSchema,
});
export const SplitOutputSchema = z.strictObject({
  available: z.boolean(),
  counts: z
    .strictObject({
      guestExpenses: z.number().int(),
      ours: z.number().int(),
      shared: z.number().int(),
      undecided: z.number().int(),
    })
    .optional(),
  defaultRule: z.enum(TripShareDefaultRule).optional(),
  enabled: z.boolean(),
  groups: z.array(GroupOutputSchema).optional(),
  missingRate: z.array(z.string()).optional(),
  people: z
    .array(
      z.strictObject({
        paid: z.number().int(),
        share: z.number().int(),
        travelerId: z.string(),
      }),
    )
    .optional(),
  settlement: SettlementSummaryOutputSchema.optional(),
  totals: z
    .strictObject({
      divided: z.number().int(),
      estimatedCount: z.number().int(),
      householdCost: z.number().int(),
      paidByOthers: z.number().int(),
      projectedShared: z.number().int(),
    })
    .optional(),
});
export const SplitItemsOutputSchema = z.strictObject({
  items: z.array(ItemOutputSchema),
  nextCursor: z.string().nullable(),
});
export const ShareItemOutputSchema = z.strictObject({
  item: ItemOutputSchema,
  shareId: z.string(),
});
export const BulkSharesOutputSchema = z.strictObject({ changed: z.number().int() });
export const GuestExpenseOutputSchema = z.strictObject({
  expenseId: z.string(),
  item: ItemOutputSchema,
});

export type BulkSharesBody = z.infer<typeof BulkSharesBodySchema>;
export type CreateGuestExpenseBody = z.infer<typeof CreateGuestExpenseBodySchema>;
export type SetShareBody = z.infer<typeof SetShareBodySchema>;
export type SplitApiType = z.infer<typeof SplitOutputSchema>;
export type SplitItemApiType = z.infer<typeof ItemOutputSchema>;
export type SplitItemsApiType = z.infer<typeof SplitItemsOutputSchema>;
export type UpdateGuestExpenseBody = z.infer<typeof UpdateGuestExpenseBodySchema>;

export class BulkSharesOutput extends createZodDto(BulkSharesOutputSchema) {}
export class GuestExpenseOutput extends createZodDto(GuestExpenseOutputSchema) {}
export class ShareItemOutput extends createZodDto(ShareItemOutputSchema) {}
export class SplitItemsOutput extends createZodDto(SplitItemsOutputSchema) {}
export class SplitOutput extends createZodDto(SplitOutputSchema) {}
