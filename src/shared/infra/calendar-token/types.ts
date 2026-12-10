export interface ICalendarTokenSigner {
  // base64url HMAC-SHA256 over `trip-calendar:<feedId>:<version>` (43 characters).
  sign(feedId: string, version: number): string;
  // Constant-time; false for a malformed or altered signature.
  verify(feedId: string, version: number, signature: string): boolean;
}
