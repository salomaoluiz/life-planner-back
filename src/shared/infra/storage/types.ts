import { Readable } from 'stream';

export type DetectedFileType = 'jpg' | 'pdf' | 'png' | 'webp';
export type FileStream = Readable;
export interface IFileStorage {
  // Idempotent.
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  // `null` when the key is not stored.
  getStream(key: string): Promise<{ size: number; stream: Readable } | null>;
  list(prefix: string): AsyncIterable<StoredFileInfo>;
  put(key: string, buffer: Buffer, options: { contentType: string }): Promise<void>;
}
export interface StoredFileInfo {
  key: string;
  modifiedAt: Date;
  size: number;
}
