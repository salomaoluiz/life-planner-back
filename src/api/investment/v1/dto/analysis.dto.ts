import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { AnalysisAnswer, AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';

const ClassApiSchema = z.enum(InvestmentAssetClass);
const KindApiSchema = z.enum(AnalysisGroupKind);
const AnswerApiSchema = z.enum(AnalysisAnswer);
const DateApiSchema = z.iso.date();
const LocaleApiSchema = z.enum(['en-US', 'pt-BR']);

const GroupClassApiSchema = z.strictObject({ assetClass: ClassApiSchema, isDefault: z.boolean() });
const GroupApiSchema = z.strictObject({
  archivedAt: z.iso.datetime().nullable(),
  assetCount: z.number().int(),
  classes: z.array(GroupClassApiSchema),
  id: z.uuid(),
  kind: KindApiSchema,
  name: z.string(),
  position: z.number().int(),
  questions: z.array(
    z.strictObject({
      hint: z.string().nullable(),
      id: z.uuid(),
      position: z.number().int(),
      text: z.string(),
    }),
  ),
  weight: z.number().int().nullable(),
});
const PerGroupApiSchema = z.strictObject({
  answered: z.number().int(),
  blank: z.number().int(),
  groupId: z.string().nullable(),
  kind: KindApiSchema,
  name: z.string(),
  no: z.number().int(),
  unknown: z.number().int(),
  weight: z.number().int().nullable(),
  yes: z.number().int(),
});
const HistoryAnswerApiSchema = z.enum(['ABSENT', 'BLANK', 'NO', 'UNKNOWN', 'YES']);

// Spec 142 section 7. Bodies are validated by the use cases; the schemas below only shape the query strings and the
// responses (the 141 review route keeps its own body schema).
export const PerGroupSchema = PerGroupApiSchema;
export const GroupsQuerySchema = z.object({
  includeArchived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  ownerId: z.uuid(),
});
export const TemplateQuerySchema = z.object({ locale: LocaleApiSchema.default('en-US') });
export const HistoryQuerySchema = z.object({
  changedOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  cursor: z.string().max(200).optional(),
  groupId: z.uuid().optional(),
});

const GroupsApiSchema = z.strictObject({ items: z.array(GroupApiSchema) });
const UpdatedGroupApiSchema = GroupApiSchema.extend({ removedFromAssets: z.number().int() });
const TemplateApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      classes: z.array(GroupClassApiSchema),
      key: z.string(),
      kind: KindApiSchema,
      name: z.string(),
      questions: z.array(z.strictObject({ hint: z.string().nullable(), text: z.string() })),
      weight: z.number().int().nullable(),
    }),
  ),
});
const AssetGroupsApiSchema = z.strictObject({
  groups: z.array(
    z.strictObject({
      id: z.uuid(),
      kind: KindApiSchema,
      name: z.string(),
      weight: z.number().int().nullable(),
    }),
  ),
});
const AnalysisApiSchema = z.strictObject({
  changes: z.array(
    z.strictObject({
      after: z.string(),
      before: z.string(),
      groupName: z.string(),
      questionText: z.string(),
    }),
  ),
  evolution: z.array(
    z.strictObject({
      failed: z.boolean(),
      reviewedOn: DateApiSchema,
      score: z.number().int().nullable(),
    }),
  ),
  groups: z.array(
    z.strictObject({
      id: z.uuid(),
      kind: KindApiSchema,
      linked: z.boolean(),
      name: z.string(),
      weight: z.number().int().nullable(),
    }),
  ),
  latest: z
    .strictObject({
      answered: z.number().int(),
      byName: z.string(),
      failed: z.boolean(),
      failingQuestions: z.array(
        z.strictObject({ groupName: z.string(), questionText: z.string() }),
      ),
      perGroup: z.array(PerGroupApiSchema),
      previousReviewedOn: DateApiSchema.nullable(),
      reviewedOn: DateApiSchema,
      reviewId: z.uuid(),
      score: z.number().int().nullable(),
      total: z.number().int(),
    })
    .nullable(),
  totalReviews: z.number().int(),
});
const FormApiSchema = z.strictObject({
  groups: z.array(
    z.strictObject({
      id: z.uuid(),
      kind: KindApiSchema,
      name: z.string(),
      questions: z.array(
        z.strictObject({
          hint: z.string().nullable(),
          id: z.uuid(),
          previousAnswer: AnswerApiSchema.nullable(),
          text: z.string(),
        }),
      ),
      weight: z.number().int().nullable(),
    }),
  ),
  previous: z
    .strictObject({
      failed: z.boolean(),
      perGroup: z.array(PerGroupApiSchema),
      reviewedOn: DateApiSchema,
      reviewId: z.uuid(),
      score: z.number().int().nullable(),
    })
    .nullable(),
});
const HistoryApiSchema = z.strictObject({
  columns: z.array(
    z.strictObject({
      byName: z.string(),
      failed: z.boolean(),
      note: z.string().nullable(),
      perGroup: z.array(PerGroupApiSchema),
      reviewedOn: DateApiSchema,
      reviewId: z.uuid(),
      score: z.number().int().nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
  rows: z.array(
    z.union([
      z.strictObject({
        cells: z.array(z.string()),
        groupId: z.string().nullable(),
        kind: z.literal('GROUP'),
        name: z.string(),
      }),
      z.strictObject({
        cells: z.array(z.strictObject({ answer: HistoryAnswerApiSchema, changed: z.boolean() })),
        kind: z.literal('QUESTION'),
        previousTexts: z.array(z.string()),
        questionId: z.string().nullable(),
        text: z.string(),
      }),
    ]),
  ),
  totalReviews: z.number().int(),
});

export type AnalysisOutputType = z.infer<typeof AnalysisApiSchema>;
export type AssetGroupsOutputType = z.infer<typeof AssetGroupsApiSchema>;
export type FormOutputType = z.infer<typeof FormApiSchema>;
export type GroupApiType = z.infer<typeof GroupApiSchema>;
export type GroupsOutputType = z.infer<typeof GroupsApiSchema>;
export type HistoryOutputType = z.infer<typeof HistoryApiSchema>;
export type TemplateOutputType = z.infer<typeof TemplateApiSchema>;
export type UpdatedGroupOutputType = z.infer<typeof UpdatedGroupApiSchema>;

export class AnalysisOutput extends createZodDto(AnalysisApiSchema) {}
export class AssetGroupsOutput extends createZodDto(AssetGroupsApiSchema) {}
export class FormOutput extends createZodDto(FormApiSchema) {}
export class GroupOutput extends createZodDto(GroupApiSchema) {}
export class GroupsOutput extends createZodDto(GroupsApiSchema) {}
export class HistoryOutput extends createZodDto(HistoryApiSchema) {}
export class TemplateOutput extends createZodDto(TemplateApiSchema) {}
export class UpdatedGroupOutput extends createZodDto(UpdatedGroupApiSchema) {}
