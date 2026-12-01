import { DevicePlatform, PushProvider } from '@notification/domain/enum';

export interface NotificationDevice {
  enabled: boolean;
  id: string;
  lastSeenAt: Date;
  name: string;
  platform: DevicePlatform;
  provider: PushProvider;
  // Never leaves the backend (section 11).
  token: string;
  userId: string;
  webAuth: null | string;
  webP256dh: null | string;
}
export interface RegisterDeviceParams {
  name: string;
  platform: DevicePlatform;
  provider: PushProvider;
  token: string;
  userId: string;
  webAuth?: string;
  webP256dh?: string;
}
// Spec 131 FR 8: what the confirmations say about a Web Push device.
export interface DeviceDeliveryStatus {
  // Any delivery in the retention window.
  hasDeliveries: boolean;
  lastDeliveredAt: Date | null;
  // Creation of the oldest notice sent here, never confirmed, newer than `lastDeliveredAt`, with its resends over.
  unconfirmedSince: Date | null;
}
export type NotificationDeviceListItem = { delivery?: DeviceDeliveryStatus } & NotificationDevice;
