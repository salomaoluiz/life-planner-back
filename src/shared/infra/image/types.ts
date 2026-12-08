export interface IImageProcessor {
  // Applies the EXIF orientation, drops every metadata block, never enlarges and re-encodes in the same format.
  // Throws when the buffer cannot be decoded.
  process(buffer: Buffer, options: { maxSide: number }): Promise<ProcessedImage>;
  // WebP, quality 70, `side` px on the longest side (never enlarged).
  thumbnail(buffer: Buffer, side: number): Promise<Buffer>;
}
export interface ProcessedImage {
  buffer: Buffer;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  height: number;
  width: number;
}
