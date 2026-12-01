export interface IAckSigner {
  // base64url HMAC-SHA256 of the delivery id; `undefined` when `NOTIFICATION_ACK_SECRET` is not set.
  sign(deliveryId: string): string | undefined;
  // Constant-time comparison; false for any malformed token or when the secret is not set.
  verify(deliveryId: string, token: string): boolean;
}
