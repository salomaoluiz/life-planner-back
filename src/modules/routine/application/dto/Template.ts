import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  ClockSchema,
  ColorSchema,
  ContextShape,
  DescriptionSchema,
  IconSchema,
  IdSchema,
  NotesSchema,
  RawObjectSchema,
  RoutineNameSchema,
  TaskNameSchema,
} from '@routine/application/dto/Routine';
import { ROUTINE_TEMPLATE_LIMITS } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const TemplateNameSchema = z.string().trim().min(1).max(ROUTINE_TEMPLATE_LIMITS.nameLength);

// Spec 184: a task of a template as the client sends it. The start date is the server's (today), people and rotation are not accepted;
// frequency/time shape errors are 422 from the value objects, the weight range is checked by the rules (WEIGHT_INVALID).
export const TemplateTaskInputSchema = z.strictObject({
  frequency: RawObjectSchema,
  name: TaskNameSchema,
  notes: NotesSchema.optional(),
  time: RawObjectSchema,
  weight: z.number().optional(),
});
export const TemplateTasksSchema = z
  .array(TemplateTaskInputSchema)
  .min(1)
  .max(ROUTINE_TEMPLATE_LIMITS.tasks);

export const CreateRoutineWithTasksSchema = z.strictObject({
  ...ContextShape,
  clock: ClockSchema,
  color: ColorSchema.optional(),
  description: DescriptionSchema.optional(),
  icon: IconSchema.optional(),
  iconCatalog: z.array(z.string()).optional(),
  name: RoutineNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  tasks: TemplateTasksSchema,
});
export type CreateRoutineWithTasksInput = z.input<typeof CreateRoutineWithTasksSchema>;

export const AddTemplateTasksSchema = z.strictObject({
  ...ContextShape,
  clock: ClockSchema,
  routineId: IdSchema,
  tasks: TemplateTasksSchema,
});
export type AddTemplateTasksInput = z.input<typeof AddTemplateTasksSchema>;

export const ListTemplatesSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  locale: z.string().max(20).optional(),
});
export type ListTemplatesInput = z.input<typeof ListTemplatesSchema>;

export const GetTemplateSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetTemplateInput = z.input<typeof GetTemplateSchema>;

export const SaveAsTemplateInputSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    description: DescriptionSchema.optional(),
    mode: z.literal('NEW'),
    name: TemplateNameSchema,
    ownerId: IdSchema,
    ownerType: z.enum(OwnerType),
  }),
  z.strictObject({ mode: z.literal('REPLACE'), templateId: IdSchema }),
]);
export const SaveAsTemplateSchema = z.strictObject({
  ...ContextShape,
  input: SaveAsTemplateInputSchema,
  routineId: IdSchema,
});
export type SaveAsTemplateInput = z.input<typeof SaveAsTemplateSchema>;

export const UpdateTemplateSchema = z
  .strictObject({
    accessibleOwners: AccessibleOwnersSchema,
    description: DescriptionSchema.optional(),
    id: IdSchema,
    name: TemplateNameSchema.optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: 'Nothing to update',
  });
export type UpdateTemplateInput = z.input<typeof UpdateTemplateSchema>;

export const DeleteTemplateSchema = GetTemplateSchema;
export type DeleteTemplateInput = GetTemplateInput;
