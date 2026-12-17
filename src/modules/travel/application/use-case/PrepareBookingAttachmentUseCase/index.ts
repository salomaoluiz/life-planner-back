import { BadRequestException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { EnvService } from '@shared/infra/env/env.service';
import { IImageProcessor } from '@shared/infra/image/types';
import { detectFileType, sha256Hex } from '@shared/infra/storage/detectFileType';
import { IFileStorage } from '@shared/infra/storage/types';
import { uuidV4 } from '@shared/infra/uuid';
import { validate } from '@shared/infra/validation';
import {
  PrepareAttachmentInput,
  PrepareAttachmentSchema,
} from '@travel/application/dto/Attachment';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripBookingAttachmentWrite } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';
import {
  buildKeys,
  contentTypeFor,
  initialName,
  normalizeName,
} from '@travel/domain/service/AttachmentRules';

// What the commit inserts, plus the owner whose quota it counts for.
export type PreparedAttachment = {
  owner: OwnerType;
  ownerId: string;
} & Omit<TripBookingAttachmentWrite, 'uploadedBy'>;

const MIN_PDF_BYTES = 64;

// Spec 152 FR 11 (a)–(c): access, type by magic bytes, image processing and the two storage writes. Nothing is in the
// database yet; the caller deletes the keys when the commit fails.
export class PrepareBookingAttachmentUseCase implements UseCaseWithParams<
  PrepareAttachmentInput,
  PreparedAttachment
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('IFileStorage') private readonly storage: IFileStorage,
    @Inject('IImageProcessor') private readonly images: IImageProcessor,
    private readonly env: EnvService,
  ) {}

  async execute(params: PrepareAttachmentInput): Promise<PreparedAttachment> {
    const input = validate(PrepareAttachmentSchema, params);
    const booking = await this.bookings.findById(input.bookingId);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    const name = this.nameOf(input.name, input.fileName);
    const type = detectFileType(input.buffer);

    if (!type) {
      throw tripRefusal(
        'ATTACHMENT_TYPE_NOT_ALLOWED',
        'Only PDF, JPG, PNG and WebP files are accepted',
      );
    }

    const id = uuidV4();
    const keys = buildKeys(id, new Date());
    const base = {
      bookingId: booking.id,
      extension: type,
      id,
      name,
      owner: trip.owner,
      ownerId: trip.ownerId,
      storageKey: keys.storageKey,
      tripId: trip.id,
    };

    if (type === 'pdf') {
      if (input.buffer.length < MIN_PDF_BYTES) {
        throw tripRefusal('ATTACHMENT_UNREADABLE', 'The file could not be read');
      }

      await this.storage.put(keys.storageKey, input.buffer, { contentType: contentTypeFor('pdf') });

      return {
        ...base,
        contentType: contentTypeFor('pdf'),
        height: null,
        sha256: sha256Hex(input.buffer),
        sizeBytes: input.buffer.length,
        thumbKey: null,
        thumbSizeBytes: 0,
        width: null,
      };
    }

    const processed = await this.images
      .process(input.buffer, { maxSide: this.env.fileImageMaxSide })
      .catch(() => {
        throw tripRefusal('ATTACHMENT_UNREADABLE', 'The file could not be read');
      });
    const thumb = await this.images.thumbnail(processed.buffer, this.env.fileThumbSide);

    try {
      await this.storage.put(keys.storageKey, processed.buffer, {
        contentType: processed.contentType,
      });
      await this.storage.put(keys.thumbKey, thumb, { contentType: 'image/webp' });
    } catch (error) {
      await Promise.all([this.storage.delete(keys.storageKey), this.storage.delete(keys.thumbKey)]);
      throw error;
    }

    return {
      ...base,
      contentType: processed.contentType,
      extension: type,
      height: processed.height,
      sha256: sha256Hex(processed.buffer),
      sizeBytes: processed.buffer.length,
      thumbKey: keys.thumbKey,
      thumbSizeBytes: thumb.length,
      width: processed.width,
    };
  }

  private nameOf(name: string | undefined, fileName: string | undefined): string {
    if (name !== undefined) {
      const normalized = normalizeName(name);

      if (!normalized) {
        throw new BadRequestException('Invalid attachment name');
      }

      return normalized;
    }

    return initialName(fileName) ?? 'Attachment';
  }
}
