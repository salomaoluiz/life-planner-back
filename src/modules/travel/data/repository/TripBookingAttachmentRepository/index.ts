import { Inject, Injectable } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import {
  ITripBookingAttachmentDatasource,
  TripBookingAttachmentRow,
} from '@travel/data/repository/datasource/ITripBookingAttachmentDatasource';
import {
  AttachmentExtension,
  TripBookingAttachmentEntity,
  TripBookingAttachmentWrite,
} from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';

function toEntity(row: TripBookingAttachmentRow): TripBookingAttachmentEntity {
  return {
    bookingId: row.booking_id,
    contentType: row.content_type,
    createdAt: row.created_at,
    extension: row.extension as AttachmentExtension,
    height: row.height,
    id: row.id,
    name: row.name,
    position: row.position,
    sha256: row.sha256,
    sizeBytes: row.size_bytes,
    storageKey: row.storage_key,
    thumbKey: row.thumb_key,
    thumbSizeBytes: row.thumb_size_bytes,
    tripId: row.trip_id,
    uploadedBy: row.uploader ? { id: row.uploader.id, name: row.uploader.name } : null,
    width: row.width,
  };
}

@Injectable()
export class TripBookingAttachmentRepository implements ITripBookingAttachmentRepository {
  constructor(
    @Inject('ITripBookingAttachmentDatasource')
    private readonly datasource: ITripBookingAttachmentDatasource,
    private readonly db: Database,
  ) {}

  async bytesByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.bytesByOwner(owner, ownerId);
  }

  async countByBooking(bookingId: string): Promise<number> {
    return this.datasource.count(bookingId);
  }

  async countByBookings(bookingIds: string[]): Promise<Map<string, number>> {
    const groups = await this.datasource.countByBookings(bookingIds);

    return new Map(groups.map((group) => [group.booking_id, group.count]));
  }

  async delete(id: string): Promise<null | TripBookingAttachmentEntity> {
    const row = await this.datasource.delete(id);

    return row ? toEntity(row) : null;
  }

  async findById(id: string): Promise<null | TripBookingAttachmentEntity> {
    const row = await this.datasource.findById(id);

    return row ? toEntity(row) : null;
  }

  async findExistingStorageKeys(keys: string[]): Promise<Set<string>> {
    return new Set(await this.datasource.existingStorageKeys(keys));
  }

  async insert(attachment: TripBookingAttachmentWrite): Promise<TripBookingAttachmentEntity> {
    return toEntity(
      await this.datasource.insert({
        booking_id: attachment.bookingId,
        content_type: attachment.contentType,
        extension: attachment.extension,
        height: attachment.height,
        id: attachment.id,
        name: attachment.name,
        sha256: attachment.sha256,
        size_bytes: attachment.sizeBytes,
        storage_key: attachment.storageKey,
        thumb_key: attachment.thumbKey,
        thumb_size_bytes: attachment.thumbSizeBytes,
        trip_id: attachment.tripId,
        uploaded_by: attachment.uploadedBy,
        width: attachment.width,
      }),
    );
  }

  async listByBooking(bookingId: string): Promise<TripBookingAttachmentEntity[]> {
    return (await this.datasource.list(bookingId)).map((row) => toEntity(row));
  }

  async rename(id: string, name: string): Promise<TripBookingAttachmentEntity> {
    return toEntity(await this.datasource.rename(id, name));
  }

  async reorder(bookingId: string, ids: string[]): Promise<void> {
    await this.datasource.setOrder(bookingId, ids);
  }

  async withUploadLock<T>(
    tripId: string,
    owner: OwnerType,
    ownerId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    return this.db.runInTransaction(async () => {
      await this.datasource.lockTrip(tripId);
      await this.datasource.lockOwnerFiles(owner, ownerId);

      return work();
    });
  }
}
