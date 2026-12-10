export type FileDisposition = 'attachment' | 'inline';
export interface FileTokenPayload {
  attachmentId: string;
  disposition: FileDisposition;
  // Unix seconds.
  exp: number;
  userId: string;
  variant: FileVariant;
}
export type FileVariant = 'original' | 'thumb';
export interface IFileTokenSigner {
  // base64url HMAC-SHA256 over `attachmentId|variant|disposition|userId|exp`.
  sign(payload: FileTokenPayload): string;
  // Constant-time; false for a malformed or altered signature and for an `exp` in the past.
  verify(payload: FileTokenPayload, signature: string, now?: Date): boolean;
}
