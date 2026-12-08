import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface ITripBookingAttachmentDatasource {
  bytesByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  count(bookingId: string): Promise<number>;
  countByBookings(bookingIds: string[]): Promise<{ booking_id: string; count: number }[]>;
  delete(id: string): Promise<null | TripBookingAttachmentRow>;
  existingStorageKeys(keys: string[]): Promise<string[]>;
  findById(id: string): Promise<null | TripBookingAttachmentRow>;
  insert(
    data: Omit<Prisma.TripBookingAttachmentUncheckedCreateInput, 'position'>,
  ): Promise<TripBookingAttachmentRow>;
  list(bookingId: string): Promise<TripBookingAttachmentRow[]>;
  lockOwnerFiles(owner: OwnerType, ownerId: string): Promise<void>;
  lockTrip(tripId: string): Promise<void>;
  rename(id: string, name: string): Promise<TripBookingAttachmentRow>;
  setOrder(bookingId: string, ids: string[]): Promise<void>;
}
export type TripBookingAttachmentRow = Prisma.TripBookingAttachmentGetPayload<{
  include: { uploader: { select: { id: true; name: true } } };
}>;
