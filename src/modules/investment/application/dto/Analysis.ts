import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  AssetClassSchema,
  IdSchema,
  OwnerIdSchema,
} from '@investment/application/dto/InvestmentCommon';
import { AnalysisAnswer, AnalysisGroupKind } from '@investment/domain/enum';
import {
  GROUP_NAME_MAX,
  QUESTION_HINT_MAX,
  QUESTION_TEXT_MAX,
} from '@investment/domain/service/AnalysisGroupRules';
import { MATRIX_LOCALES } from '@investment/domain/service/SuggestedMatrixTemplate';

const GroupNameSchema = z.string().trim().min(1).max(GROUP_NAME_MAX);
const WeightSchema = z.number().int().min(1).max(10);
const ClassesSchema = z
  .array(z.object({ assetClass: AssetClassSchema, isDefault: z.boolean().default(false) }))
  .min(1)
  .max(5);
const QuestionSchema = z.object({
  hint: z.string().trim().max(QUESTION_HINT_MAX).nullish(),
  id: IdSchema.optional(),
  text: z.string().trim().min(1).max(QUESTION_TEXT_MAX),
});
// The count limits (40 questions) answer 422 with a code, so they are checked by the use case.
const QuestionsSchema = z.array(QuestionSchema).min(1);
const LocaleSchema = z.enum(MATRIX_LOCALES);
const KindSchema = z.enum(AnalysisGroupKind);

function checkWeight(
  value: { kind?: AnalysisGroupKind; weight?: null | number },
  ctx: z.RefinementCtx,
): void {
  if (
    value.kind === AnalysisGroupKind.WEIGHTED &&
    (value.weight === undefined || value.weight === null)
  ) {
    ctx.addIssue({ code: 'custom', message: 'Weight is required', path: ['weight'] });
  }
}

export const GetAnalysisGroupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  includeArchived: z.boolean().default(false),
  ownerId: OwnerIdSchema,
});
export type GetAnalysisGroupsInput = z.input<typeof GetAnalysisGroupsSchema>;

export const CreateAnalysisGroupSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    applyDefaultToExisting: z.boolean().default(false),
    classes: ClassesSchema,
    kind: KindSchema,
    name: GroupNameSchema,
    ownerId: OwnerIdSchema,
    questions: QuestionsSchema,
    weight: WeightSchema.nullish(),
  })
  .superRefine(checkWeight);
export type CreateAnalysisGroupInput = z.input<typeof CreateAnalysisGroupSchema>;

export const UpdateAnalysisGroupSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  applyDefaultToExisting: z.boolean().default(false),
  archived: z.boolean().optional(),
  classes: ClassesSchema.optional(),
  id: IdSchema,
  kind: KindSchema.optional(),
  name: GroupNameSchema.optional(),
  questions: QuestionsSchema.optional(),
  weight: WeightSchema.nullish(),
});
export type UpdateAnalysisGroupData = z.output<typeof UpdateAnalysisGroupSchema>;
export type UpdateAnalysisGroupInput = z.input<typeof UpdateAnalysisGroupSchema>;

export const ReorderAnalysisGroupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ids: z.array(IdSchema).max(200),
  ownerId: OwnerIdSchema,
});
export type ReorderAnalysisGroupsInput = z.input<typeof ReorderAnalysisGroupsSchema>;

export const GetMatrixTemplateSchema = z.object({ locale: LocaleSchema });
export type GetMatrixTemplateInput = z.input<typeof GetMatrixTemplateSchema>;

export const ImportMatrixTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  applyDefaultsToExisting: z.boolean().default(true),
  keys: z.array(z.string().min(1)).min(1).max(20),
  locale: LocaleSchema,
  ownerId: OwnerIdSchema,
});
export type ImportMatrixTemplateInput = z.input<typeof ImportMatrixTemplateSchema>;

export const CopyAnalysisGroupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  applyDefaultsToExisting: z.boolean().default(false),
  fromOwnerId: OwnerIdSchema,
  groupIds: z.array(IdSchema).min(1).max(100).optional(),
  locale: LocaleSchema,
  toOwnerId: OwnerIdSchema,
});
export type CopyAnalysisGroupsInput = z.input<typeof CopyAnalysisGroupsSchema>;

export const AssetAnalysisSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type AssetAnalysisInput = z.input<typeof AssetAnalysisSchema>;

export const SetAssetAnalysisGroupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  groupIds: z.array(IdSchema).max(50),
  id: IdSchema,
});
export type SetAssetAnalysisGroupsInput = z.input<typeof SetAssetAnalysisGroupsSchema>;

export const GetAnalysisHistorySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  changedOnly: z.boolean().default(false),
  cursor: z.string().min(1).max(200).optional(),
  groupId: IdSchema.optional(),
  id: IdSchema,
});
export type GetAnalysisHistoryInput = z.input<typeof GetAnalysisHistorySchema>;

export const ReviewAnswersSchema = z
  .array(
    z.object({
      answer: z.enum(AnalysisAnswer).nullable(),
      questionId: IdSchema,
    }),
  )
  .max(2000);
