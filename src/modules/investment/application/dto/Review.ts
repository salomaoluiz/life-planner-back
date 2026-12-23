import { z } from 'zod';

import { ReviewAnswersSchema } from '@investment/application/dto/Analysis';
import {
  AccessibleOwnersSchema,
  IdSchema,
  OwnerIdSchema,
  ScoreSchema,
} from '@investment/application/dto/InvestmentCommon';

const TodaySchema = z.iso.date();

export const GetReviewsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: OwnerIdSchema,
  today: TodaySchema,
});
export type GetReviewsInput = z.input<typeof GetReviewsSchema>;

export const GetReviewsSummarySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: OwnerIdSchema.optional(),
  today: TodaySchema,
});
export type GetReviewsSummaryInput = z.input<typeof GetReviewsSummarySchema>;

export const SetReviewSettingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  enabled: z.boolean(),
  ownerId: OwnerIdSchema,
  today: TodaySchema,
  windowMonths: z.number().int().min(1).max(24),
});
export type SetReviewSettingsInput = z.input<typeof SetReviewSettingsSchema>;

export const MarkAssetReviewedSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  answers: ReviewAnswersSchema.optional(),
  id: IdSchema,
  note: z.string().nullish(),
  reviewerId: z.string().min(1),
  reviewerName: z.string().min(1),
  score: ScoreSchema.nullable().optional(),
  today: TodaySchema,
});
export type MarkAssetReviewedInput = z.input<typeof MarkAssetReviewedSchema>;

export const PostponeReviewSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  now: z.date().optional(),
  today: TodaySchema,
});
export type PostponeReviewInput = z.input<typeof PostponeReviewSchema>;

export const GetAssetReviewsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  cursor: z.string().min(1).max(200).optional(),
  id: IdSchema,
});
export type GetAssetReviewsInput = z.input<typeof GetAssetReviewsSchema>;

export const FindDueReviewsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  localDate: TodaySchema,
});
export type FindDueReviewsInput = z.input<typeof FindDueReviewsSchema>;

// Spec 170 section 7: the panel numbers of one asset.
export const GetReviewContextSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  today: TodaySchema,
});
export type GetReviewContextInput = z.input<typeof GetReviewContextSchema>;
