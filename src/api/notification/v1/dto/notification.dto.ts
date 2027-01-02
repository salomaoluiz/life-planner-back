import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  NOTIFICATION_ITEM_STATES,
  NOTIFICATION_KINDS,
  NOTIFICATION_LOCALES,
  NOTIFICATION_MODULES,
  NOTIFICATION_TYPES,
} from '@notification/domain/enum';

const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const TimeZoneSchema = z.string().min(1).max(64);
const LocaleSchema = z.enum(NOTIFICATION_LOCALES);
const LeadDaysSchema = z.number().int().min(0).max(30);

// Spec 124 section 7: `unread` arrives as a string.
export const NoticeListQuerySchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
  module: z.enum(NOTIFICATION_MODULES).optional(),
  unread: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});
export const NoticeIdParamSchema = z.object({ id: z.uuid() });
export const ReadAllBodySchema = z.object({ before: z.iso.datetime().optional() });

const SnapshotApiSchema = z.object({
  accountName: z.string().optional(),
  anticipated: z.boolean().optional(),
  bookingId: z.string().optional(),
  bookingKind: z.string().optional(),
  cardName: z.string().optional(),
  code: z.string().optional(),
  count: z.number().int().optional(),
  currency: z.string().optional(),
  description: z.string(),
  done: z.number().int().optional(),
  event: z.enum(['END', 'EVE', 'START']).optional(),
  eventAt: z.string().optional(),
  eventLocal: z.string().optional(),
  excerpt: z.string().optional(),
  // Spec 191 FR 21: the progress of a goal task on a reminder or late alert.
  goal: z
    .strictObject({
      goal: z.number(),
      total: z.number(),
      unit: z.string(),
      unitLabel: z.string().optional(),
    })
    .optional(),
  labels: z.array(z.string()).optional(),
  labelsLate: z.array(z.number().int()).optional(),
  lastChance: z.boolean().optional(),
  location: z.string().optional(),
  memberId: z.string().optional(),
  memberName: z.string().optional(),
  mentioned: z.boolean().optional(),
  mine: z.number().int().nullable().optional(),
  missed: z.number().int().optional(),
  missedDates: z.array(z.string()).optional(),
  mode: z.enum(['ASSIGNEE', 'ROTATION']).optional(),
  more: z.number().int().optional(),
  offsetKey: z.string().optional(),
  ownerName: z.string().optional(),
  partnerName: z.string().optional(),
  percent: z.number().int().optional(),
  periodEnd: z.string().optional(),
  periodStart: z.string().optional(),
  quantity: z.number().optional(),
  reason: z.enum(['BRAPI_EXHAUSTED', 'BRAPI_RESERVED', 'CLOSE_MISSING']).optional(),
  reinvestmentCents: z.number().int().optional(),
  reinvestmentMonth: z.string().optional(),
  reportKind: z.enum(['MONTH', 'WEEK']).optional(),
  reportRate: z.number().int().nullable().optional(),
  resetsOn: z.string().optional(),
  routineEvent: z
    .enum(['DAY_HABITS', 'DAY_OVERDUE', 'DAY_TODAY', 'LATE', 'REMINDER', 'REPORT', 'TURN'])
    .optional(),
  routineName: z.string().optional(),
  taskId: z.string().optional(),
  taskName: z.string().optional(),
  timed: z.number().int().optional(),
  timeOfDay: z.string().optional(),
  tripId: z.string().optional(),
  tripName: z.string().optional(),
  unit: z.string().optional(),
  valueCents: z.number().int().optional(),
  whose: z.enum(['ANY_MEMBER', 'MINE', 'PERSONAL', 'SEVERAL']).optional(),
  // Spec 158 FR 27: the weather sentence of the eve of the trip.
  weather: z
    .object({
      city: z.string(),
      max: z.number().int(),
      min: z.number().int(),
      rain: z.enum(['LIKELY', 'POSSIBLE', 'UNLIKELY']),
    })
    .optional(),
});
const NoticeItemApiSchema = z.object({
  dueDate: z.string(),
  route: z.string(),
  snapshot: SnapshotApiSchema,
  state: z.enum(NOTIFICATION_ITEM_STATES),
  type: z.enum(NOTIFICATION_TYPES),
});
const NoticeApiSchema = z.object({
  createdAt: z.string(),
  id: z.string(),
  itemCount: z.number().int(),
  items: z.array(NoticeItemApiSchema),
  kind: z.enum(NOTIFICATION_KINDS),
  localDate: z.string(),
  readAt: z.string().nullable(),
  title: z.string(),
});
export const NoticePageApiSchema = z.object({
  items: z.array(NoticeApiSchema),
  nextCursor: z.string().optional(),
});
export const UnreadCountApiSchema = z.object({ count: z.number().int() });
export const SummaryPreviewApiSchema = z.object({ count: z.number().int(), hasItems: z.boolean() });

const TypesApiSchema = z.object({
  FINANCE_BILL_DUE: z.boolean(),
  FINANCE_INBOX: z.boolean(),
  FINANCE_INVOICE_DUE: z.boolean(),
  INVESTMENT_REVIEW_DUE: z.boolean(),
  MARKET_DATA_SOURCE: z.boolean(),
  ROUTINE_ALERT: z.boolean(),
  ROUTINE_COMMENT: z.boolean(),
  ROUTINE_DAY: z.boolean(),
  ROUTINE_POINTS: z.boolean(),
  ROUTINE_REMINDER: z.boolean(),
  ROUTINE_REPORT: z.boolean(),
  ROUTINE_SWAP: z.boolean(),
  STOCK_EXPIRING: z.boolean(),
  STOCK_OPENED_EXPIRING: z.boolean(),
  TRAVEL_BOOKING: z.boolean(),
  TRAVEL_BUDGET: z.boolean(),
  TRAVEL_CLOSING: z.boolean(),
  TRAVEL_DAY_EXPENSES: z.boolean(),
  TRAVEL_FX_ALERT: z.boolean(),
  TRAVEL_PREPARATION: z.boolean(),
  TRAVEL_STATUS: z.boolean(),
});
export const PreferencesApiSchema = z.object({
  billLeadDays: z.number().int(),
  families: z.array(z.object({ enabled: z.boolean(), familyId: z.string(), name: z.string() })),
  groups: z.object({ ROUTINE: z.array(z.string()), TRAVEL: z.array(z.string()) }),
  invoiceLeadDays: z.number().int(),
  locale: LocaleSchema,
  quietEnd: TimeSchema,
  quietStart: TimeSchema,
  summaryTime: TimeSchema,
  tickMinutes: z.number().int(),
  timeZone: z.string(),
  types: TypesApiSchema,
});
export const UpdatePreferencesBodySchema = z
  .object({
    billLeadDays: LeadDaysSchema,
    families: z.array(z.object({ enabled: z.boolean(), familyId: z.uuid() })).max(100),
    invoiceLeadDays: LeadDaysSchema,
    locale: LocaleSchema,
    quietEnd: TimeSchema,
    quietStart: TimeSchema,
    summaryTime: TimeSchema,
    timeZone: TimeZoneSchema,
    types: TypesApiSchema.partial(),
  })
  .partial()
  .strict();

export class NoticePageOutput extends createZodDto(NoticePageApiSchema) {}
export class PreferencesOutput extends createZodDto(PreferencesApiSchema) {}
export class SummaryPreviewOutput extends createZodDto(SummaryPreviewApiSchema) {}
export class UnreadCountOutput extends createZodDto(UnreadCountApiSchema) {}
