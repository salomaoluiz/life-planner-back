export type AttachmentExtension = 'jpg' | 'pdf' | 'png' | 'webp';

// Spec 152: metadata of a file attached to a booking; `size` is after processing.
export interface TripBookingAttachmentEntity {
  bookingId: string;
  contentType: string;
  createdAt: Date;
  extension: AttachmentExtension;
  height: null | number;
  id: string;
  name: string;
  position: number;
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  thumbKey: null | string;
  thumbSizeBytes: number;
  tripId: string;
  uploadedBy: { id: string; name: string } | null;
  width: null | number;
}
// What an upload inserts (the position is the next one of the booking).
export type TripBookingAttachmentWrite = { uploadedBy: string } & Omit<
  TripBookingAttachmentEntity,
  'createdAt' | 'position' | 'uploadedBy'
>;
// Storage keys whose rows went with a booking or a trip: the caller deletes the files AFTER the commit (FR 18).
export interface DeletedFiles {
  storageKeys: string[];
}
