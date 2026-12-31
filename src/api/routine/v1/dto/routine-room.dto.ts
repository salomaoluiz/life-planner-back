import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  FrequencyApiSchema,
  MaintenanceStateApiSchema,
  RoomRefApiSchema,
  StockLinkLiteApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import {
  OccurrenceStateValue,
  ROUTINE_ROOM_LIMITS,
  RoutineScheduleMode,
  RoutineStockMode,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 185 section 7. Names and colors are checked here (the use cases check them again): a bad value is a 400 from the validation.
const DaySchema = z.iso.date();
const RoomNameSchema = z.string().trim().min(1).max(ROUTINE_ROOM_LIMITS.nameLength);
const RoomColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const RoomIconSchema = z.string().min(1).max(64);
const LocaleSchema = z.enum(['en-US', 'pt-BR']);

export const RoomListQueryApiSchema = z.strictObject({
  locale: LocaleSchema.optional(),
  ownerId: z.uuid(),
  ownerType: z.enum(OwnerType).optional(),
});
export const RoomCreateBodyApiSchema = z.strictObject({
  color: RoomColorSchema,
  icon: RoomIconSchema,
  locale: LocaleSchema.optional(),
  name: RoomNameSchema,
  ownerId: z.uuid(),
  ownerType: z.enum(OwnerType),
});
export const RoomUpdateBodyApiSchema = z
  .strictObject({
    color: RoomColorSchema.optional(),
    icon: RoomIconSchema.optional(),
    name: RoomNameSchema.optional(),
  })
  .refine(
    (body) => body.color !== undefined || body.icon !== undefined || body.name !== undefined,
    { message: 'Send a name, a color or an icon' },
  );
export const RoomOrderBodyApiSchema = z.strictObject({
  ids: z.array(z.uuid()).max(ROUTINE_ROOM_LIMITS.rooms),
  locale: LocaleSchema.optional(),
  ownerId: z.uuid(),
  ownerType: z.enum(OwnerType),
});
// `roomId` is a room id or `NONE` (tasks with no room).
export const MaintenanceQueryApiSchema = z.strictObject({
  ownerId: z.uuid().optional(),
  roomId: z.union([z.uuid(), z.literal('NONE')]).optional(),
});

const RoomApiSchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  owner: z.strictObject({ id: z.string(), type: z.enum(OwnerType) }),
  position: z.number().int(),
  // The active tasks of active routines that use the room.
  taskCount: z.number().int(),
});
const RoomsApiSchema = z.strictObject({
  items: z.array(RoomApiSchema),
  readOnly: z.boolean(),
});
const RoomItemApiSchema = z.strictObject({ item: RoomApiSchema });
const RoomOrderApiSchema = z.strictObject({ items: z.array(RoomApiSchema) });

const MaintenanceItemApiSchema = z.strictObject({
  frequency: FrequencyApiSchema,
  lastDone: z
    .strictObject({
      daysAgo: z.number().int(),
      doneById: z.string().nullable(),
      doneByName: z.string().nullable(),
      doneOn: DaySchema,
      note: z.string().nullable(),
    })
    .nullable(),
  lastDoneBefore: DaySchema.nullable(),
  maintenance: MaintenanceStateApiSchema,
  name: z.string(),
  next: z
    .strictObject({
      daysOverdue: z.number().int().optional(),
      daysUntil: z.number().int().optional(),
      dueDate: DaySchema,
      state: z.enum([OccurrenceStateValue.OVERDUE, OccurrenceStateValue.PENDING]),
    })
    .nullable(),
  ownerId: z.string(),
  ownerType: z.enum(OwnerType),
  readOnly: z.boolean(),
  roomId: z.uuid().nullable(),
  routineId: z.uuid(),
  scheduleMode: z.enum(RoutineScheduleMode),
  // Spec 186: the items of the task and when they are taken out.
  stockItems: z.array(StockLinkLiteApiSchema),
  stockMode: z.enum(RoutineStockMode),
  taskId: z.uuid(),
});
const MaintenanceApiSchema = z.strictObject({
  counts: z.strictObject({
    later: z.number().int(),
    overdue: z.number().int(),
    soon: z.number().int(),
  }),
  owners: z.array(
    z.strictObject({
      id: z.string(),
      // The family name; "" for a personal owner (the client shows "Personal").
      name: z.string(),
      readOnly: z.boolean(),
      type: z.enum(OwnerType),
    }),
  ),
  rooms: z.array(RoomRefApiSchema),
  routines: z.array(
    z.strictObject({ color: z.string(), icon: z.string(), id: z.uuid(), name: z.string() }),
  ),
  sections: z.strictObject({
    later: z.array(MaintenanceItemApiSchema),
    overdue: z.array(MaintenanceItemApiSchema),
    soon: z.array(MaintenanceItemApiSchema),
  }),
  today: DaySchema,
});

export type MaintenanceApiType = z.infer<typeof MaintenanceApiSchema>;
export type RoomApiType = z.infer<typeof RoomApiSchema>;
export type RoomItemApiType = z.infer<typeof RoomItemApiSchema>;
export type RoomOrderApiType = z.infer<typeof RoomOrderApiSchema>;
export type RoomsApiType = z.infer<typeof RoomsApiSchema>;

export class MaintenanceOutput extends createZodDto(MaintenanceApiSchema) {}
export class RoomItemOutput extends createZodDto(RoomItemApiSchema) {}
export class RoomOrderOutput extends createZodDto(RoomOrderApiSchema) {}
export class RoomsOutput extends createZodDto(RoomsApiSchema) {}
