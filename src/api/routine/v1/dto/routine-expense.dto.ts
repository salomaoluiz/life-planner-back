import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { RoutineGroupType, RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';

// Spec 187 section 7. Money is integer cents; absent optional fields are omitted, never null.
const DaySchema = z.iso.date();
const CursorSchema = z.string().min(1).max(100);

export const ExpensesQueryApiSchema = z.strictObject({
  cursor: CursorSchema.optional(),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});
export const CandidatesQueryApiSchema = z.strictObject({
  cursor: CursorSchema.optional(),
  from: DaySchema.optional(),
  q: z.string().max(100).optional(),
  to: DaySchema.optional(),
});
export const LinksBodyApiSchema = z.strictObject({
  items: z
    .array(z.strictObject({ groupId: z.uuid(), groupType: z.enum(RoutineGroupType) }))
    .min(1)
    .max(100),
  taskId: z.uuid().optional(),
});
export const TaskBodyApiSchema = z.strictObject({ taskId: z.uuid().nullable() });
export const ScopeQueryApiSchema = z.strictObject({ scope: z.enum(RoutineUnlinkScope).optional() });

const PayerApiSchema = z.strictObject({ id: z.string(), name: z.string() });
const ExpenseItemApiSchema = z.strictObject({
  approx: z.literal(true).optional(),
  canOpen: z.boolean(),
  canRemove: z.boolean(),
  categoryId: z.string().optional(),
  currency: z.string(),
  date: DaySchema,
  description: z.string(),
  groupId: z.string(),
  groupType: z.enum(RoutineGroupType),
  id: z.string(),
  installment: z.strictObject({ count: z.number().int(), number: z.number().int() }).optional(),
  kind: z.enum(['EXPENSE', 'INCOME']),
  occurrence: z.strictObject({ number: z.number().int() }).optional(),
  paid: z.literal(true).optional(),
  payer: PayerApiSchema.optional(),
  personal: z.literal(true).optional(),
  planned: z.literal(true).optional(),
  sourceName: z.string().optional(),
  taskId: z.string().optional(),
  value: z.number().int(),
  valueBrl: z.number().int().optional(),
});
const MonthSummaryApiSchema = z.strictObject({
  approx: z.literal(true).optional(),
  count: z.number().int(),
  missingRate: z.number().int(),
  month: z.string(),
  planned: z.number().int().optional(),
  plannedCount: z.number().int().optional(),
  total: z.number().int(),
});
const Last12SummaryApiSchema = z.strictObject({
  approx: z.literal(true).optional(),
  average: z.number().int(),
  byMonth: z.array(z.strictObject({ month: z.string(), total: z.number().int() })),
  byTask: z.array(z.strictObject({ taskId: z.string().nullable(), total: z.number().int() })),
  missingRate: z.number().int().optional(),
  total: z.number().int(),
});
const StockSummaryApiSchema = z.strictObject({
  approx: z.boolean(),
  last12: z.number().int(),
  missingRate: z.number().int().optional(),
  month: z.number().int(),
  noValueCount: z.number().int(),
});
const CategoryLookupApiSchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  id: z.string(),
  name: z.string(),
  path: z.array(z.string()),
});
const ExpensesApiSchema = z.strictObject({
  items: z.array(ExpenseItemApiSchema),
  lookups: z.strictObject({
    categories: z.array(CategoryLookupApiSchema),
    tasks: z.array(z.strictObject({ id: z.string(), name: z.string() })),
  }),
  nextCursor: z.string().nullable(),
  summary: z
    .strictObject({
      last12: Last12SummaryApiSchema,
      month: MonthSummaryApiSchema,
      stock: StockSummaryApiSchema,
    })
    .optional(),
});
const CandidateApiSchema = z.strictObject({
  categoryId: z.string().optional(),
  currency: z.string(),
  currentRoutine: z.strictObject({ id: z.string(), name: z.string() }).optional(),
  date: DaySchema,
  description: z.string(),
  frequency: z.strictObject({ interval: z.number().int(), unit: z.string() }).optional(),
  groupId: z.string(),
  groupType: z.enum(RoutineGroupType),
  installmentCount: z.number().int().optional(),
  kind: z.enum(['EXPENSE', 'INCOME']),
  payer: PayerApiSchema.optional(),
  projected: z.literal(true).optional(),
  sourceName: z.string().optional(),
  value: z.number().int(),
});
const CandidatesApiSchema = z.strictObject({
  items: z.array(CandidateApiSchema),
  lookups: z.strictObject({ categories: z.array(CategoryLookupApiSchema) }),
  nextCursor: z.string().nullable(),
  suggestions: z.array(CandidateApiSchema).optional(),
});
const LinkedApiSchema = z.strictObject({
  linked: z.number().int(),
  moved: z.number().int(),
});
const UpdatedApiSchema = z.strictObject({ updated: z.number().int() });

export type CandidateApiType = z.infer<typeof CandidateApiSchema>;
export type CandidatesApiType = z.infer<typeof CandidatesApiSchema>;
export type CategoryLookupApiType = z.infer<typeof CategoryLookupApiSchema>;
export type ExpenseItemApiType = z.infer<typeof ExpenseItemApiSchema>;
export type ExpensesApiType = z.infer<typeof ExpensesApiSchema>;
export type LinkedApiType = z.infer<typeof LinkedApiSchema>;
export type UpdatedApiType = z.infer<typeof UpdatedApiSchema>;

export class CandidatesOutput extends createZodDto(CandidatesApiSchema) {}
export class ExpensesOutput extends createZodDto(ExpensesApiSchema) {}
export class LinkedOutput extends createZodDto(LinkedApiSchema) {}
export class UpdatedOutput extends createZodDto(UpdatedApiSchema) {}
