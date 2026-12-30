import { z } from 'zod';

import { RoutineSwapKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);
// The user's clock and time zone are resolved by the API layer; the client never sends "now".
const ClockSchema = z.object({
  minutes: z.number().int().min(0).max(1439),
  today: z.iso.date(),
});
const MemberLoaderSchema = z.custom<(familyId: string) => Promise<string[]>>(
  (value) => typeof value === 'function',
);
const DaySchema = z.iso.date();
// The length of a note or a reason is a business rule (422 MESSAGE_TOO_LONG), so it is not capped here.
const NoteSchema = z.string().nullable().optional();
// `now` is only injected by tests; the API leaves it out.
const NowShape = { now: z.date().optional() };

export const CreateSwapRequestSchema = z
  .strictObject({
    accessibleOwners: AccessibleOwnersSchema,
    clock: ClockSchema,
    dueDate: DaySchema,
    kind: z.enum(RoutineSwapKind),
    loadMemberIds: MemberLoaderSchema,
    message: NoteSchema,
    swapDueDate: DaySchema.nullable().optional(),
    swapTaskId: IdSchema.nullable().optional(),
    targetUserId: IdSchema.nullable().optional(),
    taskId: IdSchema,
    timeZone: z.string().min(1),
    userId: IdSchema,
    ...NowShape,
  })
  // A PASS carries no counterpart; a SWAP carries both halves of it (a missing half is a malformed body).
  .refine(
    (value) =>
      value.kind === RoutineSwapKind.PASS
        ? value.swapTaskId == null && value.swapDueDate == null
        : (value.swapTaskId == null) === (value.swapDueDate == null),
    { message: 'The counterpart does not match the kind' },
  );
export type CreateSwapRequestInput = z.input<typeof CreateSwapRequestSchema>;

export const SwapOptionsSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  familyId: IdSchema,
  loadMemberIds: MemberLoaderSchema,
  targetUserId: IdSchema,
  userId: IdSchema,
  ...NowShape,
});
export type SwapOptionsInput = z.input<typeof SwapOptionsSchema>;

// Accept, refuse and cancel act on one request of the caller.
export const ResolveSwapSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  id: IdSchema,
  loadMemberIds: MemberLoaderSchema,
  userId: IdSchema,
  ...NowShape,
});
export type ResolveSwapInput = z.input<typeof ResolveSwapSchema>;

export const GetSwapRequestsSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  familyId: IdSchema.optional(),
  loadMemberIds: MemberLoaderSchema,
  userId: IdSchema,
  ...NowShape,
});
export type GetSwapRequestsInput = z.input<typeof GetSwapRequestsSchema>;

export const SetOwnerSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  dueDate: DaySchema,
  loadMemberIds: MemberLoaderSchema,
  ownerUserId: IdSchema,
  reason: NoteSchema,
  taskId: IdSchema,
  userId: IdSchema,
  ...NowShape,
});
export type SetOwnerInput = z.input<typeof SetOwnerSchema>;

export const TaskTurnsSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  from: DaySchema.optional(),
  taskId: IdSchema,
  to: DaySchema.optional(),
  userId: IdSchema,
  ...NowShape,
});
export type TaskTurnsInput = z.input<typeof TaskTurnsSchema>;

export const CleanupSwapSchema = z.strictObject({ now: z.date() });
export type CleanupSwapInput = z.input<typeof CleanupSwapSchema>;

export const FilterOpenSwapSchema = z.strictObject({
  ids: z.array(IdSchema),
  now: z.date(),
});
export type FilterOpenSwapInput = z.input<typeof FilterOpenSwapSchema>;
