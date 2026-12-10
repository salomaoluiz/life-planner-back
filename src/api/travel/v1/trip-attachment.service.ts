import { Injectable } from '@nestjs/common';

import { AttachmentFilesService } from '@api/travel/v1/attachment-files.service';
import {
  AttachmentApiType,
  AttachmentLimitsApiType,
  AttachmentsApiType,
  AttachmentWriteApiType,
} from '@api/travel/v1/dto/attachment.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { EnvService } from '@shared/infra/env/env.service';
import { CommitBookingAttachmentUseCase } from '@travel/application/use-case/CommitBookingAttachmentUseCase';
import { DeleteBookingAttachmentUseCase } from '@travel/application/use-case/DeleteBookingAttachmentUseCase';
import {
  AttachmentFile,
  GetAttachmentFileUseCase,
} from '@travel/application/use-case/GetAttachmentFileUseCase';
import { GetBookingAttachmentsUseCase } from '@travel/application/use-case/GetBookingAttachmentsUseCase';
import { GetTripFileBytesByOwnerUseCase } from '@travel/application/use-case/GetTripFileBytesByOwnerUseCase';
import { PrepareBookingAttachmentUseCase } from '@travel/application/use-case/PrepareBookingAttachmentUseCase';
import { RenameBookingAttachmentUseCase } from '@travel/application/use-case/RenameBookingAttachmentUseCase';
import { ReorderBookingAttachmentsUseCase } from '@travel/application/use-case/ReorderBookingAttachmentsUseCase';
import { SignAttachmentLinkUseCase } from '@travel/application/use-case/SignAttachmentLinkUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { quotaState } from '@travel/domain/service/AttachmentRules';

export function toAttachmentOutput(
  item: { thumbUrl?: string } & TripBookingAttachmentEntity,
): AttachmentApiType {
  return {
    contentType: item.contentType,
    createdAt: item.createdAt.toISOString(),
    extension: item.extension,
    ...(item.height === null ? {} : { height: item.height }),
    id: item.id,
    name: item.name,
    position: item.position,
    sizeBytes: item.sizeBytes,
    ...(item.thumbUrl ? { thumbUrl: item.thumbUrl } : {}),
    ...(item.uploadedBy ? { uploadedBy: item.uploadedBy } : {}),
    ...(item.width === null ? {} : { width: item.width }),
  };
}

// Spec 152: the API resolves who the caller is and aggregates the travel use cases. The owner quota sums what every
// module that stores files holds for the owner (today only travel).
@Injectable()
export class TripAttachmentService {
  constructor(
    private readonly getBookingAttachmentsUseCase: GetBookingAttachmentsUseCase,
    private readonly prepareBookingAttachmentUseCase: PrepareBookingAttachmentUseCase,
    private readonly commitBookingAttachmentUseCase: CommitBookingAttachmentUseCase,
    private readonly renameBookingAttachmentUseCase: RenameBookingAttachmentUseCase,
    private readonly reorderBookingAttachmentsUseCase: ReorderBookingAttachmentsUseCase,
    private readonly deleteBookingAttachmentUseCase: DeleteBookingAttachmentUseCase,
    private readonly signAttachmentLinkUseCase: SignAttachmentLinkUseCase,
    private readonly getAttachmentFileUseCase: GetAttachmentFileUseCase,
    private readonly getTripFileBytesByOwnerUseCase: GetTripFileBytesByOwnerUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly attachmentFilesService: AttachmentFilesService,
    private readonly env: EnvService,
  ) {}

  async delete(userId: string, id: string): Promise<void> {
    const { storageKeys } = await this.deleteBookingAttachmentUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    this.attachmentFilesService.removeAfterCommit(storageKeys);
  }

  async file(
    userId: string | undefined,
    id: string,
    query: {
      disposition: 'attachment' | 'inline';
      exp?: number;
      sig?: string;
      uid?: string;
      variant: 'original' | 'thumb';
    },
  ): Promise<AttachmentFile> {
    const signed =
      query.sig !== undefined && query.exp !== undefined && query.uid !== undefined
        ? { exp: query.exp, mode: 'signed' as const, sig: query.sig, userId: query.uid }
        : undefined;

    if (query.sig !== undefined && !signed) {
      // A `sig` without its `exp`/`uid` is a broken link: the same 403 as an altered one.
      return this.getAttachmentFileUseCase.execute({
        access: { exp: 0, mode: 'signed', sig: query.sig, userId: 'unknown' },
        disposition: query.disposition,
        id,
        variant: query.variant,
      });
    }

    return this.getAttachmentFileUseCase.execute({
      access: signed ?? {
        accessibleOwners: await this.getAccessibleOwners(userId ?? ''),
        mode: 'jwt',
      },
      disposition: query.disposition,
      id,
      variant: query.variant,
    });
  }

  async link(
    userId: string,
    id: string,
    body: { disposition?: 'attachment' | 'inline'; variant?: 'original' },
  ): Promise<{ expiresAt: string; url: string }> {
    const link = await this.signAttachmentLinkUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      ...body,
      id,
      userId,
    });

    return { expiresAt: link.expiresAt.toISOString(), url: link.url };
  }

  async list(userId: string, bookingId: string): Promise<AttachmentsApiType> {
    const result = await this.getBookingAttachmentsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      bookingId,
      userId,
    });
    const used = await this.getTripFileBytesByOwnerUseCase.execute({
      owner: result.trip.owner,
      ownerId: result.trip.ownerId,
    });

    return {
      canWrite: result.canWrite,
      items: result.items.map(toAttachmentOutput),
      limits: this.limits(used),
    };
  }

  async rename(userId: string, id: string, name: string): Promise<{ item: AttachmentApiType }> {
    const { after } = await this.renameBookingAttachmentUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      name,
    });

    return { item: toAttachmentOutput(after) };
  }

  async reorder(userId: string, bookingId: string, ids: string[]): Promise<void> {
    await this.reorderBookingAttachmentsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      bookingId,
      ids,
    });
  }

  // FR 11: write the files, then the row; when the row is refused the files go.
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  private limits(usedBytes: number): AttachmentLimitsApiType {
    return {
      imageMaxSide: this.env.fileImageMaxSide,
      maxBytes: this.env.fileMaxBytes,
      maxPerBooking: this.env.tripBookingMaxAttachments,
      quota: quotaState(usedBytes, this.env.fileOwnerQuotaBytes, this.env.fileQuotaWarnPercent),
    };
  }

  async upload(
    userId: string,
    bookingId: string,
    file: { buffer: Buffer; originalname?: string },
    name: string | undefined,
  ): Promise<AttachmentWriteApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const prepared = await this.prepareBookingAttachmentUseCase.execute({
      accessibleOwners,
      bookingId,
      buffer: file.buffer,
      fileName: file.originalname,
      name,
    });

    try {
      const { item, usedBytes } = await this.commitBookingAttachmentUseCase.execute({
        accessibleOwners,
        prepared,
        userId,
      });

      return {
        item: toAttachmentOutput(item),
        limits: this.limits(usedBytes),
      };
    } catch (error) {
      await this.attachmentFilesService.discard(
        prepared.thumbKey ? [prepared.storageKey, prepared.thumbKey] : [prepared.storageKey],
      );
      throw error;
    }
  }
}
