import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { ExpenseApiSchema } from '@api/travel/v1/dto/trip.dto';
import { TripDayReason, TripDayState } from '@travel/domain/enum';

// Spec 147 section 7. Amounts are BRL cents, shares are basis points.
const CategoryLookupSchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  id: z.string(),
  name: z.string(),
});
const DaySchema = z.iso.date();
const AvailableShape = {
  allowance: z
    .strictObject({
      amount: z.number().int(),
      destination: z
        .strictObject({
          amount: z.number().int(),
          currency: z.string(),
          rate: z.string(),
          rateDate: DaySchema,
        })
        .optional(),
      leftToday: z.number().int(),
      spentToday: z.number().int(),
      usedBp: z.number().int(),
    })
    .nullable(),
  approxMissing: z.number().int(),
  date: DaySchema,
  dayNumber: z.number().int(),
  days: z.array(z.strictObject({ date: DaySchema, spent: z.number().int() })).optional(),
  daysLeft: z.number().int(),
  exhaustedBy: z.number().int().nullable(),
  fallback: z
    .strictObject({
      averagePerDay: z.number().int().optional(),
      spentToday: z.number().int(),
    })
    .nullable(),
  lookups: z
    .strictObject({
      categories: z.array(CategoryLookupSchema),
      travelers: z.array(z.strictObject({ id: z.string(), name: z.string() })),
    })
    .optional(),
  outsideDaily: z
    .strictObject({ categoryIds: z.array(z.string()), spentToday: z.number().int() })
    .optional(),
  readOnly: z.boolean(),
  state: z.enum(TripDayState),
  today: z
    .strictObject({ count: z.number().int(), rows: z.array(ExpenseApiSchema).optional() })
    .optional(),
  totalDays: z.number().int(),
  wallets: z
    .array(
      z.strictObject({
        accountId: z.string(),
        approxBrl: z.number().int(),
        balance: z.number().int(),
        name: z.string(),
      }),
    )
    .optional(),
};
// `available: false` carries only `reason`; the figures exist only when it is true.
export const DayApiSchema = z.strictObject({
  ...z.strictObject(AvailableShape).partial().shape,
  available: z.boolean(),
  reason: z.enum(TripDayReason).optional(),
});

export const DayQuerySchema = z.object({
  summary: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  today: DaySchema,
});

export type DayApiType = z.infer<typeof DayApiSchema>;

export class TripDayOutput extends createZodDto(DayApiSchema) {}
