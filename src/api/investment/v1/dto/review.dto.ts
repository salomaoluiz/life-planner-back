import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PerGroupSchema } from '@api/investment/v1/dto/analysis.dto';
import { AnalysisAnswer, InvestmentAssetClass } from '@investment/domain/enum';

const AssetClassApiSchema = z.enum(InvestmentAssetClass);
const DateApiSchema = z.iso.date();
const QuotesApiSchema = z.strictObject({ asOf: z.iso.datetime().nullable(), stale: z.boolean() });
const SettingsApiSchema = z.strictObject({
  enabled: z.boolean(),
  ownerId: z.uuid(),
  windowMonths: z.number().int(),
});
const CountsApiSchema = z.strictObject({
  dueToday: z.number().int(),
  neverReviewed: z.number().int(),
  overdue: z.number().int(),
  total: z.number().int(),
});
const SnapshotApiSchema = z.strictObject({
  costCents: z.number().int(),
  currency: z.string(),
  currentValueCents: z.number().int(),
  portfolioBp: z.number().int().nullable(),
  quantity: z.string().nullable(),
  quoteAsOf: z.iso.datetime().nullable(),
  resultBp: z.number().int().nullable(),
  score: z.number().int().nullable(),
  unitPriceCents: z.number().int().nullable(),
});
const ReviewApiSchema = z.strictObject({
  byName: z.string(),
  id: z.uuid(),
  // Spec 142 FR 16: the matrix result stored on the review, null when the asset had no linked group.
  matrix: z.strictObject({ failed: z.boolean(), score: z.number().int().nullable() }).nullable(),
  note: z.string().nullable(),
  reviewedOn: DateApiSchema,
  snapshot: SnapshotApiSchema,
});
const QueueItemApiSchema = z.strictObject({
  assetClass: AssetClassApiSchema,
  assetId: z.uuid(),
  lastReviewedOn: DateApiSchema.nullable(),
  name: z.string(),
  nextReviewOn: DateApiSchema,
  ticker: z.string().nullable(),
});

// Spec 141 section 7. Money in cents, percentages in basis points, dates `YYYY-MM-DD`.
export const ReviewsQuerySchema = z.object({ ownerId: z.uuid(), today: DateApiSchema.optional() });
export const ReviewsSummaryQuerySchema = z.object({
  ownerId: z.uuid().optional(),
  today: DateApiSchema.optional(),
});
export const SetReviewSettingsBodySchema = z.strictObject({
  enabled: z.boolean(),
  ownerId: z.uuid(),
  today: DateApiSchema.optional(),
  windowMonths: z.number(),
});
export const MarkReviewedBodySchema = z.strictObject({
  answers: z
    .array(
      z.strictObject({ answer: z.enum(AnalysisAnswer).nullable(), questionId: z.string().min(1) }),
    )
    .max(2000)
    .optional(),
  note: z.string().nullish(),
  score: z.number().nullish(),
  today: DateApiSchema.optional(),
});
export const PostponeReviewBodySchema = z.strictObject({ today: DateApiSchema.optional() });
export const ReviewContextQuerySchema = z.object({ today: DateApiSchema.optional() });
export const AssetReviewsQuerySchema = z.object({ cursor: z.string().max(200).optional() });

const ReviewsApiSchema = z.strictObject({
  agenda: z.array(z.strictObject({ assetId: z.uuid(), nextReviewOn: DateApiSchema })),
  capacityPerDay: z.number().int(),
  counts: CountsApiSchema,
  featured: z
    .strictObject({
      asset: z.strictObject({
        assetClass: AssetClassApiSchema,
        currency: z.string(),
        id: z.uuid(),
        name: z.string(),
        ticker: z.string().nullable(),
      }),
      daysUntilDue: z.number().int(),
      lastReview: ReviewApiSchema.nullable(),
      nextReviewOn: DateApiSchema,
      now: z.strictObject({
        currentValueCents: z.number().int(),
        portfolioBp: z.number().int().nullable(),
        quantity: z.string().nullable(),
        resultBp: z.number().int().nullable(),
        score: z.number().int().nullable(),
        unitPriceCents: z.number().int().nullable(),
      }),
      sinceLastReview: z
        .strictObject({
          incomesReceivedCents: z.number().int(),
          operations: z.record(z.string(), z.number().int()),
        })
        .nullable(),
    })
    .nullable(),
  queue: z.strictObject({
    overdue: z.array(QueueItemApiSchema),
    today: z.array(QueueItemApiSchema),
    upcoming: z.array(QueueItemApiSchema),
  }),
  quotes: QuotesApiSchema,
  settings: SettingsApiSchema,
});
const ReviewsSummaryApiSchema = z.strictObject({
  counts: CountsApiSchema,
  dueAssetIds: z.array(z.uuid()),
  enabled: z.boolean(),
  longestAgo: z
    .strictObject({
      assetId: z.uuid(),
      days: z.number().int(),
      name: z.string(),
      ticker: z.string().nullable(),
    })
    .nullable(),
});
const ReviewSettingsApiSchema = z.strictObject({
  counts: CountsApiSchema,
  settings: SettingsApiSchema,
});
const MarkReviewedApiSchema = z.strictObject({
  matrix: z
    .strictObject({
      answered: z.number().int(),
      failed: z.boolean(),
      perGroup: z.array(PerGroupSchema),
      score: z.number().int().nullable(),
      total: z.number().int(),
    })
    .nullable(),
  nextReviewOn: DateApiSchema,
  review: ReviewApiSchema,
});
// Spec 170 section 7: the numbers of the panel "Dados para responder". Amounts in BRL cents, shares in basis points.
const ReviewContextApiSchema = z.strictObject({
  assetClass: z.strictObject({
    assetClass: AssetClassApiSchema,
    currentBp: z.number().int(),
    gapCents: z.number().int().nullable(),
    status: z.enum(['ABOVE', 'BELOW', 'NO_TARGET', 'ON_TARGET']),
    targetBp: z.number().int().nullable(),
  }),
  concentration: z.strictObject({
    classBp: z.number().int(),
    classRoomCents: z.number().int().nullable(),
    idealInClassBp: z.number().int().nullable(),
    maxClassBp: z.number().int().nullable(),
    maxPortfolioBp: z.number().int().nullable(),
    portfolioBp: z.number().int(),
    portfolioRoomCents: z.number().int().nullable(),
  }),
  price: z.strictObject({
    averagePriceCents: z.number().int().nullable(),
    change12mBp: z.number().int().nullable(),
    incomes12mCents: z.number().int().nullable(),
    resultBp: z.number().int().nullable(),
    unitPriceCents: z.number().int().nullable(),
    yieldOnCostBp: z.number().int().nullable(),
  }),
  quotes: QuotesApiSchema,
  sector: z.strictObject({
    assetCount: z.number().int(),
    name: z.string().nullable(),
    ownerSectors: z.array(z.string()),
    portfolioBp: z.number().int(),
    source: z.enum(['AUTO', 'MANUAL']).nullable(),
  }),
  topPositions: z.array(
    z.strictObject({
      assetId: z.uuid(),
      name: z.string(),
      portfolioBp: z.number().int(),
      sameSector: z.boolean(),
      sector: z.string().nullable(),
      ticker: z.string().nullable(),
    }),
  ),
});
const PostponeApiSchema = z.strictObject({
  nextReviewOn: DateApiSchema,
  undoUntil: z.iso.datetime(),
});
const UndoApiSchema = z.strictObject({ nextReviewOn: DateApiSchema });
const AssetReviewsApiSchema = z.strictObject({
  enabled: z.boolean(),
  items: z.array(ReviewApiSchema),
  nextCursor: z.string().nullable(),
  nextReviewOn: DateApiSchema.nullable(),
});

export type AssetReviewsOutputType = z.infer<typeof AssetReviewsApiSchema>;
export type MarkReviewedOutputType = z.infer<typeof MarkReviewedApiSchema>;
export type PostponeOutputType = z.infer<typeof PostponeApiSchema>;
export type ReviewApiType = z.infer<typeof ReviewApiSchema>;
export type ReviewContextOutputType = z.infer<typeof ReviewContextApiSchema>;
export type ReviewSettingsOutputType = z.infer<typeof ReviewSettingsApiSchema>;
export type ReviewsOutputType = z.infer<typeof ReviewsApiSchema>;
export type ReviewsSummaryOutputType = z.infer<typeof ReviewsSummaryApiSchema>;
export type UndoOutputType = z.infer<typeof UndoApiSchema>;

export class AssetReviewsOutput extends createZodDto(AssetReviewsApiSchema) {}
export class MarkReviewedOutput extends createZodDto(MarkReviewedApiSchema) {}
export class PostponeOutput extends createZodDto(PostponeApiSchema) {}
export class ReviewContextOutput extends createZodDto(ReviewContextApiSchema) {}
export class ReviewSettingsOutput extends createZodDto(ReviewSettingsApiSchema) {}
export class ReviewsOutput extends createZodDto(ReviewsApiSchema) {}
export class ReviewsSummaryOutput extends createZodDto(ReviewsSummaryApiSchema) {}
export class UndoOutput extends createZodDto(UndoApiSchema) {}
