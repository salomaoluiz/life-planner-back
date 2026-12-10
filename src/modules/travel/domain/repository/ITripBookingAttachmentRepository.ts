import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  TripBookingAttachmentEntity,
  TripBookingAttachmentWrite,
} from '@travel/domain/entity/TripBookingAttachmentEntity';

export interface ITripBookingAttachmentRepository {
  // Bytes (`size_bytes + thumb_size_bytes`) stored for the owner of the trips.
  bytesByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  countByBooking(bookingId: string): Promise<number>;
  // Only bookings with attachments appear in the map.
  countByBookings(bookingIds: string[]): Promise<Map<string, number>>;
  // Removes the row and returns it (its keys are deleted by the caller after commit).
  delete(id: string): Promise<null | TripBookingAttachmentEntity>;
  // Storage keys that still have a row (batches of 1,000).
  findById(id: string): Promise<null | TripBookingAttachmentEntity>;
  findExistingStorageKeys(keys: string[]): Promise<Set<string>>;
  // Inserts at the end of the booking.
  insert(attachment: TripBookingAttachmentWrite): Promise<TripBookingAttachmentEntity>;
  // Ordered by position, with the uploader's name.
  listByBooking(bookingId: string): Promise<TripBookingAttachmentEntity[]>;
  rename(id: string, name: string): Promise<TripBookingAttachmentEntity>;
  // Positions 0..n-1 in the order of `ids`, one statement.
  reorder(bookingId: string, ids: string[]): Promise<void>;
  // FR 11 (d): trip row lock + advisory lock of the owner's files, then `work` in the same transaction.
  withUploadLock<T>(
    tripId: string,
    owner: OwnerType,
    ownerId: string,
    work: () => Promise<T>,
  ): Promise<T>;
}
