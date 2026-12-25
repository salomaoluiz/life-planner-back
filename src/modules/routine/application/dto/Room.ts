import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  ClockSchema,
  ColorSchema,
  ContextShape,
  IconSchema,
  IdSchema,
} from '@routine/application/dto/Routine';
import { ROUTINE_ROOM_LIMITS } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const RoomNameSchema = z.string().trim().min(1).max(ROUTINE_ROOM_LIMITS.nameLength);
const LocaleSchema = z.string().max(20).optional();
// The icon names of the shared catalog, resolved by the API layer only when an icon is sent.
const IconCatalogSchema = z.array(z.string()).optional();

// Spec 185 FR 1-4: the rooms of an owner. `ownerType` is optional on a read (the owner id is looked up in the readable owners).
export const ListRoomsSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  locale: LocaleSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType).optional(),
});
export type ListRoomsInput = z.input<typeof ListRoomsSchema>;

export const CreateRoomSchema = z.strictObject({
  ...ContextShape,
  color: ColorSchema,
  icon: IconSchema,
  iconCatalog: IconCatalogSchema,
  locale: LocaleSchema,
  name: RoomNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
});
export type CreateRoomInput = z.input<typeof CreateRoomSchema>;

export const UpdateRoomSchema = z
  .strictObject({
    accessibleOwners: AccessibleOwnersSchema,
    color: ColorSchema.optional(),
    icon: IconSchema.optional(),
    iconCatalog: IconCatalogSchema,
    name: RoomNameSchema.optional(),
    roomId: IdSchema,
  })
  .refine(
    (value) => value.color !== undefined || value.icon !== undefined || value.name !== undefined,
    { message: 'Nothing to update' },
  );
export type UpdateRoomInput = z.input<typeof UpdateRoomSchema>;

export const ReorderRoomsSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  ids: z.array(IdSchema).max(ROUTINE_ROOM_LIMITS.rooms),
  locale: LocaleSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
});
export type ReorderRoomsInput = z.input<typeof ReorderRoomsSchema>;

export const DeleteRoomSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  roomId: IdSchema,
});
export type DeleteRoomInput = z.input<typeof DeleteRoomSchema>;

// Spec 185 FR 20-23: the maintenance list. `roomId` is a room id or `NONE` (tasks with no room); the done-by names come from a loader
// the API layer passes (the module imports no other module).
export const MaintenanceQuerySchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  loadUserNames: z.custom<(ids: string[]) => Promise<Map<string, string>>>(
    (value) => typeof value === 'function',
  ),
  ownerId: IdSchema.optional(),
  roomId: z.string().min(1).optional(),
  userId: IdSchema,
});
export type MaintenanceQueryInput = z.input<typeof MaintenanceQuerySchema>;
