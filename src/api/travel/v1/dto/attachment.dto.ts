import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// Spec 152 section 7. Absent optional fields are omitted.
export const RenameAttachmentBodySchema = z.object({ name: z.string() });
export const ReorderAttachmentsBodySchema = z.object({ ids: z.array(z.string().min(1)) });
export const AttachmentLinkBodySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).optional(),
  variant: z.literal('original').optional(),
});
export const AttachmentFileQuerySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).default('inline'),
  exp: z.coerce.number().int().optional(),
  sig: z.string().optional(),
  uid: z.string().optional(),
  variant: z.enum(['original', 'thumb']).default('original'),
});

const AttachmentSchema = z.strictObject({
  contentType: z.string(),
  createdAt: z.iso.datetime(),
  extension: z.enum(['jpg', 'pdf', 'png', 'webp']),
  height: z.number().int().optional(),
  id: z.uuid(),
  name: z.string(),
  position: z.number().int(),
  sizeBytes: z.number().int(),
  thumbUrl: z.string().optional(),
  uploadedBy: z.strictObject({ id: z.uuid(), name: z.string() }).optional(),
  width: z.number().int().optional(),
});
const LimitsSchema = z.strictObject({
  imageMaxSide: z.number().int(),
  maxBytes: z.number().int(),
  maxPerBooking: z.number().int(),
  quota: z.strictObject({
    limitBytes: z.number().int(),
    usedBytes: z.number().int(),
    warn: z.boolean(),
  }),
});

export type AttachmentApiType = z.infer<typeof AttachmentSchema>;
export type AttachmentLimitsApiType = z.infer<typeof LimitsSchema>;
export type AttachmentsApiType = z.infer<typeof AttachmentsOutput.schema>;
export type AttachmentWriteApiType = z.infer<typeof AttachmentWriteOutput.schema>;

export class AttachmentItemOutput extends createZodDto(
  z.strictObject({ item: AttachmentSchema }),
) {}
export class AttachmentLinkOutput extends createZodDto(
  z.strictObject({ expiresAt: z.iso.datetime(), url: z.string() }),
) {}
export class AttachmentsOutput extends createZodDto(
  z.strictObject({
    canWrite: z.boolean(),
    items: z.array(AttachmentSchema),
    limits: LimitsSchema,
  }),
) {}
export class AttachmentWriteOutput extends createZodDto(
  z.strictObject({ item: AttachmentSchema, limits: LimitsSchema }),
) {}
