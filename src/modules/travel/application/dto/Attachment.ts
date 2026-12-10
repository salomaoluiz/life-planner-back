import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);

export const GetBookingAttachmentsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  bookingId: IdSchema,
});
export type GetBookingAttachmentsInput = z.input<typeof GetBookingAttachmentsSchema>;

export const GetAttachmentSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetAttachmentInput = z.input<typeof GetAttachmentSchema>;

export const PrepareAttachmentSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  bookingId: IdSchema,
  buffer: z.instanceof(Buffer),
  fileName: z.string().optional(),
  name: z.string().optional(),
});
export type PrepareAttachmentInput = z.input<typeof PrepareAttachmentSchema>;

export const CommitAttachmentSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  prepared: z.object({
    bookingId: IdSchema,
    contentType: z.string(),
    extension: z.enum(['jpg', 'pdf', 'png', 'webp']),
    height: z.number().nullable(),
    id: IdSchema,
    name: z.string(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
    sha256: z.string(),
    sizeBytes: z.number(),
    storageKey: z.string(),
    thumbKey: z.string().nullable(),
    thumbSizeBytes: z.number(),
    tripId: IdSchema,
    width: z.number().nullable(),
  }),
  userId: IdSchema,
});
export type CommitAttachmentInput = z.input<typeof CommitAttachmentSchema>;

export const RenameAttachmentSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  name: z.string(),
});
export type RenameAttachmentInput = z.input<typeof RenameAttachmentSchema>;

export const ReorderAttachmentsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  bookingId: IdSchema,
  ids: z.array(IdSchema),
});
export type ReorderAttachmentsInput = z.input<typeof ReorderAttachmentsSchema>;

export const FileBytesSchema = z.object({ owner: z.enum(OwnerType), ownerId: IdSchema });
export type FileBytesInput = z.input<typeof FileBytesSchema>;

export const CountAttachmentsSchema = z.object({ bookingIds: z.array(IdSchema) });
export type CountAttachmentsInput = z.input<typeof CountAttachmentsSchema>;

export const SignAttachmentLinkSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  disposition: z.enum(['inline', 'attachment']).optional(),
  id: IdSchema,
  userId: IdSchema,
  variant: z.literal('original').optional(),
});
export type SignAttachmentLinkInput = z.input<typeof SignAttachmentLinkSchema>;

export const GetAttachmentFileSchema = z.object({
  access: z.discriminatedUnion('mode', [
    z.object({ accessibleOwners: AccessibleOwnersSchema, mode: z.literal('jwt') }),
    z.object({
      exp: z.number(),
      mode: z.literal('signed'),
      sig: z.string(),
      userId: IdSchema,
    }),
  ]),
  disposition: z.enum(['inline', 'attachment']),
  id: IdSchema,
  variant: z.enum(['original', 'thumb']),
});
export type GetAttachmentFileInput = z.input<typeof GetAttachmentFileSchema>;
