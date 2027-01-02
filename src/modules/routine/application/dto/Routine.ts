import { z } from 'zod';

import {
  GOAL_UNIT_LABEL_MAX,
  ROUTINE_LIMITS,
  RoutineGoalUnit,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineStockMode,
} from '@routine/domain/enum';
import { decodeRoutineCursor } from '@routine/domain/service/RoutineCursor';
import { LinkItemFacts } from '@routine/domain/service/RoutineStockLinkRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const ROTATION_INPUT_MAX = 21;
// Spec 191: the goal as the client sends it; the scale, the range and the label are business rules (422 GOAL_INVALID), so only the
// types are checked here. `unitLabel` is not capped here either (the rule answers LABEL).
export const GoalInputSchema = z.strictObject({
  amount: z.number(),
  step: z.number().optional(),
  unit: z.enum(RoutineGoalUnit),
  unitLabel: z
    .string()
    .max(GOAL_UNIT_LABEL_MAX * 4)
    .nullable()
    .optional(),
});
export const IdSchema = z.string().min(1);
export const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);
export const DaySchema = z.iso.date();
export const RoutineNameSchema = z.string().trim().min(1).max(ROUTINE_LIMITS.routineNameLength);
export const TaskNameSchema = z.string().trim().min(1).max(ROUTINE_LIMITS.taskNameLength);
export const ColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/)
  .transform((value) => value.toUpperCase());
// "" and null both clear the text.
export const DescriptionSchema = z
  .string()
  .trim()
  .max(ROUTINE_LIMITS.descriptionLength)
  .nullable()
  .transform((value) => (value === '' ? null : value));
export const NotesSchema = z
  .string()
  .trim()
  .max(ROUTINE_LIMITS.notesLength)
  .nullable()
  .transform((value) => (value === '' ? null : value));
// The shape of frequency and time is checked by the value objects (a logical error is a 422 with its code).
export const RawObjectSchema = z.record(z.string(), z.unknown());
export const IconSchema = z.string().min(1).max(64);
// The user's clock is resolved by the API layer from their time zone; the client never sends "now".
export const ClockSchema = z.object({
  minutes: z.number().int().min(0).max(1439),
  today: z.iso.date(),
});
// Spec 175: the client never sends the anchor (strict); 21 members pass here so the rules answer ROTATION_MEMBERS_COUNT.
export const RotationInputSchema = z.strictObject({
  memberIds: z.array(IdSchema).max(ROTATION_INPUT_MAX),
  startMemberId: IdSchema.optional(),
  unit: z.enum(RoutineRotationUnit),
});
export type RotationInput = z.input<typeof RotationInputSchema>;
// Spec 186: the links of a task (the whole list replaces the stored one). The limit, duplicates and quantities are business rules
// (422), so only a generous array cap and the types are checked here.
const STOCK_ITEMS_INPUT_MAX = 50;
export const StockItemsInputSchema = z
  .array(z.strictObject({ itemId: IdSchema, quantity: z.union([z.string(), z.number()]) }))
  .max(STOCK_ITEMS_INPUT_MAX);
// What the API layer read about the items of the body (one batched snapshot); an item the user cannot read is simply absent.
export const StockFactsSchema = z.custom<Map<string, LinkItemFacts>>(
  (value) => value instanceof Map,
);
// Resolves the accepted member ids of a family; the API layer owns the family lookup.
const MemberLoaderSchema = z.custom<(familyId: string) => Promise<string[]>>(
  (value) => typeof value === 'function',
);

// Fields the API layer adds; never taken from the client.
export const ContextShape = {
  accessibleOwners: AccessibleOwnersSchema,
  userId: IdSchema,
};

export const CreateRoutineSchema = z.strictObject({
  ...ContextShape,
  color: ColorSchema.optional(),
  description: DescriptionSchema.optional(),
  icon: IconSchema.optional(),
  // The icon names of the shared catalog, resolved by the API layer only when an icon is sent.
  iconCatalog: z.array(z.string()).optional(),
  name: RoutineNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
});
export type CreateRoutineInput = z.input<typeof CreateRoutineSchema>;

// Decision 4: three exclusive shapes: fields, `archived` alone, or the move alone.
export const UpdateRoutineSchema = z
  .strictObject({
    ...ContextShape,
    archived: z.boolean().optional(),
    color: ColorSchema.optional(),
    description: DescriptionSchema.optional(),
    icon: IconSchema.optional(),
    iconCatalog: z.array(z.string()).optional(),
    id: IdSchema,
    // Spec 185: the language of the rooms seeded for the family on an owner move (unknown: en-US).
    locale: z.string().max(20).optional(),
    name: RoutineNameSchema.optional(),
    ownerId: IdSchema.optional(),
    ownerType: z.enum(OwnerType).optional(),
  })
  .superRefine((value, context) => {
    const fields = ['color', 'description', 'icon', 'name'].filter(
      (key) => (value as Record<string, unknown>)[key] !== undefined,
    );
    const moving = value.ownerType !== undefined || value.ownerId !== undefined;
    const shapes = [value.archived !== undefined, moving, fields.length > 0].filter(Boolean);

    if (shapes.length !== 1) {
      context.addIssue({
        code: 'custom',
        message: 'Send fields, archived or the new owner, one at a time',
      });
    }

    if (moving && (value.ownerType === undefined || value.ownerId === undefined)) {
      context.addIssue({ code: 'custom', message: 'ownerType and ownerId go together' });
    }
  });
export type UpdateRoutineInput = z.input<typeof UpdateRoutineSchema>;

export const ListRoutinesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  archived: z.boolean().default(false),
  cursor: z
    .string()
    .max(300)
    .refine((value) => decodeRoutineCursor(value) !== null, 'Invalid cursor')
    .optional(),
  ownerId: IdSchema.optional(),
});
export type ListRoutinesInput = z.input<typeof ListRoutinesSchema>;

export const DeleteRoutineSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type DeleteRoutineInput = z.input<typeof DeleteRoutineSchema>;
// Spec 182: the detail also reads the viewer's clock and time zone (the streak and the 30 day rate need today).
export const GetRoutineSchema = DeleteRoutineSchema.extend({
  clock: ClockSchema,
  timeZone: z.string().min(1),
});
export type GetRoutineInput = z.input<typeof GetRoutineSchema>;

export const CreateTaskSchema = z
  .strictObject({
    ...ContextShape,
    assigneeIds: z
      .array(IdSchema)
      .max(ROUTINE_LIMITS.assignees + 1)
      .default([]),
    clock: ClockSchema,
    endDate: DaySchema.nullable().optional(),
    frequency: RawObjectSchema,
    // Spec 191: absent or null = no goal.
    goal: GoalInputSchema.nullable().optional(),
    // Spec 185: the day of the last time done (only with FROM_LAST_DONE, checked by the rules: LAST_DONE_INVALID).
    lastDoneBefore: DaySchema.nullable().optional(),
    loadMemberIds: MemberLoaderSchema,
    // Spec 185: true / false stores the choice, null / absent = automatic.
    maintenance: z.boolean().nullable().optional(),
    name: TaskNameSchema,
    notes: NotesSchema.optional(),
    roomId: IdSchema.nullable().optional(),
    rotation: RotationInputSchema.optional(),
    routineId: IdSchema,
    scheduleMode: z.enum(RoutineScheduleMode).optional(),
    // Spec 185: absent only for FROM_LAST_DONE (the server picks it); the rules answer the rest.
    startDate: DaySchema.optional(),
    // Spec 186: absent = AUTO and no links.
    stockFacts: StockFactsSchema.optional(),
    stockItems: StockItemsInputSchema.optional(),
    stockMode: z.enum(RoutineStockMode).optional(),
    time: RawObjectSchema,
    // Spec 176: integer 1-5 is checked by the rules (WEIGHT_INVALID answers 422, not 400).
    weight: z.number().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.startDate === undefined &&
      value.scheduleMode !== RoutineScheduleMode.FROM_LAST_DONE
    ) {
      context.addIssue({ code: 'custom', message: 'startDate is required', path: ['startDate'] });
    }
  });
export type CreateTaskInput = z.input<typeof CreateTaskSchema>;

export const UpdateTaskSchema = z
  .strictObject({
    ...ContextShape,
    archived: z.boolean().optional(),
    assigneeIds: z
      .array(IdSchema)
      .max(ROUTINE_LIMITS.assignees + 1)
      .optional(),
    clock: ClockSchema,
    endDate: DaySchema.nullable().optional(),
    expectedAssigneeIds: z.array(IdSchema).max(ROUTINE_LIMITS.assignees).optional(),
    frequency: RawObjectSchema.optional(),
    // Spec 191: undefined = unchanged, null = remove the goal.
    goal: GoalInputSchema.nullable().optional(),
    lastDoneBefore: DaySchema.nullable().optional(),
    loadMemberIds: MemberLoaderSchema,
    maintenance: z.boolean().nullable().optional(),
    name: TaskNameSchema.optional(),
    notes: NotesSchema.optional(),
    roomId: IdSchema.nullable().optional(),
    rotation: RotationInputSchema.nullable().optional(),
    scheduleMode: z.enum(RoutineScheduleMode).optional(),
    startDate: DaySchema.optional(),
    // Spec 186: omitted = unchanged, [] = remove all, a list replaces the stored one.
    stockFacts: StockFactsSchema.optional(),
    stockItems: StockItemsInputSchema.optional(),
    stockMode: z.enum(RoutineStockMode).optional(),
    taskId: IdSchema,
    time: RawObjectSchema.optional(),
    weight: z.number().optional(),
  })
  .superRefine((value, context) => {
    const others = [
      'assigneeIds',
      'endDate',
      'frequency',
      'goal',
      'lastDoneBefore',
      'maintenance',
      'name',
      'notes',
      'roomId',
      'rotation',
      'scheduleMode',
      'startDate',
      'stockItems',
      'stockMode',
      'time',
      'weight',
    ];
    const sent = others.filter((key) => (value as Record<string, unknown>)[key] !== undefined);

    if (value.archived !== undefined && sent.length > 0) {
      context.addIssue({ code: 'custom', message: 'archived travels alone' });
    }

    if (value.archived === undefined && sent.length === 0) {
      context.addIssue({ code: 'custom', message: 'Nothing to update' });
    }
  });
export type UpdateTaskInput = z.input<typeof UpdateTaskSchema>;

export const DeleteTaskSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  taskId: IdSchema,
});
export type DeleteTaskInput = z.input<typeof DeleteTaskSchema>;

export const OwnerPurgeSchema = z.object({ owner: z.enum(OwnerType), ownerId: IdSchema });
export type OwnerPurgeInput = z.input<typeof OwnerPurgeSchema>;

export const RemoveAssigneesSchema = z.object({
  familyId: IdSchema,
  today: DaySchema,
  userId: IdSchema,
});
export type RemoveAssigneesInput = z.input<typeof RemoveAssigneesSchema>;
