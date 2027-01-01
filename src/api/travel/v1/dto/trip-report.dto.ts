import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripBudgetState, TripStatus } from '@travel/domain/enum';

// Spec 148 section 7. Amounts are BRL cents, shares are basis points, the average rate is a 4-decimal string.
const DaySchema = z.iso.date();
const IdsQuerySchema = z
  .string()
  .max(400)
  .transform((value) =>
    value
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );

export const ReportQuerySchema = z.object({ today: DaySchema });
export const CompareQuerySchema = z.object({
  ids: IdsQuerySchema.pipe(z.array(z.uuid()).min(2).max(4)),
  today: DaySchema.optional(),
});
export const CompareCandidatesQuerySchema = z.object({ cursor: z.string().max(200).optional() });

const MarksSchema = z.strictObject({ highest: z.string(), lowest: z.string() });
const BudgetFiguresSchema = z.strictObject({
  actual: z.number().int(),
  budgeted: z.number().int().nullable(),
  difference: z.number().int().nullable(),
  state: z.enum(TripBudgetState),
});

const ReportApiSchema = z.strictObject({
  budget: z
    .strictObject({
      lines: z.array(
        BudgetFiguresSchema.extend({
          budgeted: z.number().int(),
          categoryId: z.string(),
          difference: z.number().int(),
          lineId: z.string(),
        }),
      ),
      other: BudgetFiguresSchema,
      total: z.number().int(),
      usedBp: z.number().int(),
    })
    .nullable(),
  categories: z.array(
    z.strictObject({
      amount: z.number().int(),
      bp: z.number().int(),
      categoryId: z.string().nullable(),
      children: z.array(z.strictObject({ amount: z.number().int(), categoryId: z.string() })),
    }),
  ),
  // Spec 163 FR 22: "Closed on" under the title.
  closedAt: z.string().nullable(),
  currencies: z.array(
    z.strictObject({
      brl: z.number().int(),
      currency: z.string(),
      original: z.number().int(),
      rate: z.string().nullable(),
    }),
  ),
  days: z.array(z.strictObject({ amount: z.number().int(), date: DaySchema })),
  // Spec 162 FR 23: gain positive, loss negative; null while nothing was exchanged back.
  exchangeResult: z.strictObject({ brl: z.number().int(), exchanges: z.number().int() }).nullable(),
  // Spec 163 FR 22: Σ IOF of the rows the user reads (BRL cents), 0 while none was stored.
  iofPaid: z.number().int(),
  lookups: z.strictObject({
    categories: z.array(
      z.strictObject({
        color: z.string(),
        icon: z.string(),
        id: z.string(),
        name: z.string(),
        parentId: z.string().nullable(),
      }),
    ),
    users: z.array(z.strictObject({ id: z.string(), name: z.string() })),
  }),
  partial: z.boolean(),
  payers: z.array(
    z.strictObject({
      amount: z.number().int(),
      bp: z.number().int(),
      kind: z.enum(['FAMILY', 'USER']),
      userId: z.string().nullable(),
    }),
  ),
  phases: z.strictObject({
    after: z.number().int(),
    before: z.number().int(),
    during: z.number().int(),
    duringPerDay: z.number().int(),
  }),
  summary: z.strictObject({
    approxMissing: z.number().int(),
    averageSoFar: z.number().int().nullable(),
    days: z.number().int(),
    estimated: z.number().int(),
    perDay: z.number().int(),
    perPerson: z.number().int(),
    perPersonPerDay: z.number().int(),
    plannedStillToCome: z.number().int(),
    total: z.number().int(),
  }),
  trip: z.strictObject({
    currency: z.string().nullable(),
    endDate: DaySchema,
    id: z.string(),
    name: z.string(),
    startDate: DaySchema,
    status: z.enum(TripStatus),
    travelerCount: z.number().int(),
  }),
});
const CompareApiSchema = z.strictObject({
  categories: z.array(
    z.strictObject({
      amounts: z.record(z.string(), z.number().int()),
      key: z.string(),
      marks: MarksSchema.nullable(),
      name: z.string().nullable(),
      perDay: z.record(z.string(), z.number().int()),
    }),
  ),
  marks: z.record(z.string(), MarksSchema.nullable()),
  trips: z.array(
    z.strictObject({
      budgetUsedBp: z.number().int().nullable(),
      days: z.number().int(),
      id: z.string(),
      name: z.string(),
      partial: z.boolean(),
      perDay: z.number().int(),
      perPerson: z.number().int(),
      perPersonPerDay: z.number().int(),
      status: z.enum(TripStatus),
      total: z.number().int(),
      travelers: z.number().int(),
    }),
  ),
});
const CompareCandidatesApiSchema = z.strictObject({
  defaultIds: z.array(z.string()),
  items: z.array(
    z.strictObject({
      endDate: DaySchema,
      id: z.string(),
      name: z.string(),
      startDate: DaySchema,
      status: z.enum(TripStatus),
    }),
  ),
  nextCursor: z.string().nullable(),
});

export type CompareApiType = z.infer<typeof CompareApiSchema>;
export type CompareCandidatesApiType = z.infer<typeof CompareCandidatesApiSchema>;
export type ReportApiType = z.infer<typeof ReportApiSchema>;

export class CompareCandidatesOutput extends createZodDto(CompareCandidatesApiSchema) {}
export class CompareOutput extends createZodDto(CompareApiSchema) {}
export class TripReportOutput extends createZodDto(ReportApiSchema) {}
