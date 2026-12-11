import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripChecklistGroup } from '@travel/domain/enum';
import { PRESET_KEYS } from '@travel/domain/service/TripChecklistPresets';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const TodaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LocaleSchema = z.enum(['en-US', 'pt-BR']).default('en-US');
const TitleSchema = z.string().trim().min(1).max(120);
// An empty note is no note.
const NotesSchema = z
  .string()
  .trim()
  .max(500)
  .transform((value) => (value === '' ? null : value));
const DaysBeforeSchema = z.number().int().min(0).max(365);

export const GetTripChecklistSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  summary: z.boolean().optional(),
  today: TodaySchema,
  tripId: IdSchema,
});
export type GetTripChecklistInput = z.input<typeof GetTripChecklistSchema>;

// FR 1, 3: `perTraveler` creates one item per traveler and excludes a responsible.
export const CreateChecklistItemsSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    daysBefore: DaysBeforeSchema.nullable().optional(),
    group: z.enum(TripChecklistGroup).default(TripChecklistGroup.OTHER),
    notes: NotesSchema.nullable().optional(),
    perTraveler: z.boolean().optional(),
    title: TitleSchema,
    travelerId: IdSchema.nullable().optional(),
    tripId: IdSchema,
    userId: IdSchema,
  })
  .refine((input) => !(input.perTraveler && input.travelerId), {
    message: 'Send travelerId or perTraveler, not both',
    path: ['perTraveler'],
  });
export type CreateChecklistItemsInput = z.input<typeof CreateChecklistItemsSchema>;

export const UpdateChecklistItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  daysBefore: DaysBeforeSchema.nullable().optional(),
  group: z.enum(TripChecklistGroup).optional(),
  id: IdSchema,
  notes: NotesSchema.nullable().optional(),
  title: TitleSchema.optional(),
  travelerId: IdSchema.nullable().optional(),
});
export type UpdateChecklistItemInput = z.input<typeof UpdateChecklistItemSchema>;

export const ChecklistItemRefSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  userId: IdSchema,
});
export type ChecklistItemRefInput = z.input<typeof ChecklistItemRefSchema>;

const TemplateItemSchema = z.object({
  daysBefore: DaysBeforeSchema.nullable()
    .optional()
    .transform((value) => value ?? null),
  group: z.enum(TripChecklistGroup).default(TripChecklistGroup.OTHER),
  notes: NotesSchema.nullable()
    .optional()
    .transform((value) => value ?? null),
  perTraveler: z.boolean().default(false),
  title: TitleSchema,
});

export const ApplyChecklistTemplatesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  locale: LocaleSchema,
  templates: z
    .array(
      z.union([
        z.object({ preset: z.enum(PRESET_KEYS as [string, ...string[]]) }),
        z.object({ templateId: IdSchema }),
      ]),
    )
    .min(1)
    .max(5),
  tripId: IdSchema,
  userId: IdSchema,
});
export type ApplyChecklistTemplatesInput = z.input<typeof ApplyChecklistTemplatesSchema>;

export const ListChecklistTemplatesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  locale: LocaleSchema,
});
export type ListChecklistTemplatesInput = z.input<typeof ListChecklistTemplatesSchema>;

export const ChecklistTemplateRefSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type ChecklistTemplateRefInput = z.input<typeof ChecklistTemplateRefSchema>;

const TemplateNameSchema = z.string().trim().min(1).max(60);

export const CreateChecklistTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  items: z.array(TemplateItemSchema).max(100),
  name: TemplateNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  userId: IdSchema,
});
export type CreateChecklistTemplateInput = z.input<typeof CreateChecklistTemplateSchema>;

export const UpdateChecklistTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  items: z.array(TemplateItemSchema).max(100).optional(),
  name: TemplateNameSchema.optional(),
});
export type UpdateChecklistTemplateInput = z.input<typeof UpdateChecklistTemplateSchema>;

export const SaveChecklistAsTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  name: TemplateNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  tripId: IdSchema,
  userId: IdSchema,
});
export type SaveChecklistAsTemplateInput = z.input<typeof SaveChecklistAsTemplateSchema>;

export const HomeChecklistCountsSchema = z.object({
  today: TodaySchema,
  tripIds: z.array(IdSchema),
});
export type HomeChecklistCountsInput = z.input<typeof HomeChecklistCountsSchema>;

export const DeleteChecklistTemplatesByOwnerSchema = z.object({
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
export type DeleteChecklistTemplatesByOwnerInput = z.input<
  typeof DeleteChecklistTemplatesByOwnerSchema
>;
