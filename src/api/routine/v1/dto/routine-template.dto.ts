import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { GoalApiSchema, GoalInputApiSchema } from '@api/routine/v1/dto/routine-goal-shared.dto';
import {
  FrequencyApiSchema,
  RoutineApiSchema,
  TaskApiSchema,
  TimeApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import {
  ROUTINE_ROOM_LIMITS,
  ROUTINE_TEMPLATE_LIMITS,
  RoutineScheduleMode,
  RoutineTemplateGroup,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const TemplateNameSchema = z.string().trim().min(1).max(ROUTINE_TEMPLATE_LIMITS.nameLength);
const DescriptionSchema = z.string().trim().max(ROUTINE_TEMPLATE_LIMITS.descriptionLength);

// Spec 184 section 7. The task sent by the client (create and batch): the start date, people and rotation are not accepted; the shape of
// `frequency`/`time` is checked by the value objects (422 with its code).
const InputTaskApiSchema = z.strictObject({
  frequency: z.record(z.string(), z.unknown()),
  // Spec 191: copied only to a personal target and a frequency that takes a goal.
  goal: GoalInputApiSchema.nullable().optional(),
  // Spec 185: the stored maintenance choice, the room NAME (resolved or created in the target owner) and the schedule mode.
  maintenance: z.boolean().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  notes: z.string().trim().max(1000).nullable().optional(),
  room: z.string().trim().max(ROUTINE_ROOM_LIMITS.nameLength).nullable().optional(),
  scheduleMode: z.enum(RoutineScheduleMode).optional(),
  time: z.record(z.string(), z.unknown()),
  weight: z.number().optional(),
});

// `GET /routines/templates?locale=`: an unknown locale answers en-US (the use case falls back).
export const TemplatesQueryApiSchema = z.strictObject({ locale: z.string().max(20).optional() });
export const SaveAsTemplateBodyApiSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    description: DescriptionSchema.nullable().optional(),
    mode: z.literal('NEW'),
    name: TemplateNameSchema,
    ownerId: z.uuid(),
    ownerType: z.enum(OwnerType),
  }),
  z.strictObject({ mode: z.literal('REPLACE'), templateId: z.uuid() }),
]);
export const UpdateTemplateBodyApiSchema = z
  .strictObject({
    description: DescriptionSchema.nullable().optional(),
    name: TemplateNameSchema.optional(),
  })
  .refine((body) => body.name !== undefined || body.description !== undefined, {
    message: 'Send a name or a description',
  });
export const BatchTasksBodyApiSchema = z.strictObject({
  // Spec 185: the language of the rooms seeded or created for the owner.
  locale: z.string().max(20).optional(),
  tasks: z.array(InputTaskApiSchema).min(1).max(ROUTINE_TEMPLATE_LIMITS.tasks),
});
// `templateName` of `POST /routines` only feeds the history entry.
export const TemplateNameApiSchema = TemplateNameSchema.optional();

// Spec 185: `maintenance` is the stored choice (null: automatic); a saved template carries the room NAME, a preset `{ key, name }`.
const TemplateTaskApiSchema = z.strictObject({
  frequency: FrequencyApiSchema,
  // Spec 191: the goal of the task (absent without one).
  goal: GoalApiSchema.optional(),
  maintenance: z.boolean().nullable(),
  name: z.string(),
  notes: z.string().nullable(),
  room: z.string().nullable(),
  scheduleMode: z.enum(RoutineScheduleMode),
  time: TimeApiSchema,
  weight: z.number().int(),
});
const PresetTaskApiSchema = TemplateTaskApiSchema.extend({
  room: z.strictObject({ key: z.string(), name: z.string() }).nullable(),
});
const PresetApiSchema = z.strictObject({
  color: z.string(),
  description: z.string(),
  group: z.enum(RoutineTemplateGroup),
  icon: z.string(),
  key: z.string(),
  name: z.string(),
  tasks: z.array(PresetTaskApiSchema),
});
// The payloads hold no people: the owner name is the family name or "" for a personal owner (the client shows "Personal").
const TemplateItemApiSchema = z.strictObject({
  canWrite: z.boolean(),
  color: z.string(),
  description: z.string().nullable(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  owner: z.strictObject({ id: z.string(), name: z.string(), type: z.enum(OwnerType) }),
  taskCount: z.number().int(),
  taskPreview: z.array(z.string()),
});
const TemplatesApiSchema = z.strictObject({
  groups: z.array(z.strictObject({ key: z.enum(RoutineTemplateGroup), name: z.string() })),
  items: z.array(TemplateItemApiSchema),
  presets: z.array(PresetApiSchema),
});
const TemplateReadApiSchema = z.strictObject({
  canWrite: z.boolean(),
  template: TemplateItemApiSchema.extend({ tasks: z.array(TemplateTaskApiSchema) }),
});
const TemplateWriteApiSchema = z.strictObject({ template: TemplateItemApiSchema });
const BatchTasksApiSchema = z.strictObject({
  created: z.number().int(),
  items: z.array(TaskApiSchema),
  // Spec 185: the names of the rooms the batch created in the owner.
  roomsCreated: z.array(z.string()),
  skipped: z.array(z.string()),
});
// `POST /routines`: `taskCount` is present only when `tasks` was sent (the 173 body is byte-identical otherwise).
const RoutineCreatedApiSchema = z.strictObject({
  item: RoutineApiSchema,
  // Spec 185: present only when `tasks` was sent.
  roomsCreated: z.array(z.string()).optional(),
  taskCount: z.number().int().optional(),
});

export type BatchTasksApiType = z.infer<typeof BatchTasksApiSchema>;
export type PresetTaskApiType = z.infer<typeof PresetTaskApiSchema>;
export type RoutineCreatedApiType = z.infer<typeof RoutineCreatedApiSchema>;
export type TemplateItemApiType = z.infer<typeof TemplateItemApiSchema>;
export type TemplateReadApiType = z.infer<typeof TemplateReadApiSchema>;
export type TemplatesApiType = z.infer<typeof TemplatesApiSchema>;
export type TemplateTaskApiType = z.infer<typeof TemplateTaskApiSchema>;
export type TemplateWriteApiType = z.infer<typeof TemplateWriteApiSchema>;

export class BatchTasksOutput extends createZodDto(BatchTasksApiSchema) {}
export class RoutineCreatedOutput extends createZodDto(RoutineCreatedApiSchema) {}
export class TemplateReadOutput extends createZodDto(TemplateReadApiSchema) {}
export class TemplatesOutput extends createZodDto(TemplatesApiSchema) {}
export class TemplateWriteOutput extends createZodDto(TemplateWriteApiSchema) {}
