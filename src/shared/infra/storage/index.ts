import { Injectable } from '@nestjs/common';
import { createReadStream } from 'fs';
import { lstat, mkdir, readdir, realpath, rename, rm, stat, writeFile } from 'fs/promises';
import { dirname, join, resolve, sep } from 'path';

import { EnvService } from '@shared/infra/env/env.service';

import { IFileStorage, StoredFileInfo } from './types';

const KEY_PATTERN = /^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

export function assertSafeKey(key: string): void {
  if (!KEY_PATTERN.test(key) || key.split('/').some((part) => part === '..' || part === '.')) {
    throw new Error('Invalid storage key');
  }
}

// Spec 152 FR 1: the `local` driver. Writes go to a temporary file and are renamed (atomic); keys are validated and
// never resolve outside the root.
@Injectable()
export class LocalFileStorage implements IFileStorage {
  private tempCounter = 0;

  constructor(private readonly env: EnvService) {}

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    return (await this.statFile(key)) !== null;
  }

  async getStream(key: string) {
    const info = await this.statFile(key);

    if (!info) {
      return null;
    }

    return { size: info.size, stream: createReadStream(this.pathOf(key)) };
  }

  async *list(prefix: string): AsyncIterable<StoredFileInfo> {
    const root = resolve(this.env.fileStoragePath);

    yield* this.walk(root, join(root, ...prefix.split('/').filter(Boolean)), root);
  }

  // The content type (third argument of `IFileStorage.put`) is for drivers that store it; the local one ignores it.
  private async assertInsideRoot(directory: string): Promise<void> {
    const root = await realpath(resolve(this.env.fileStoragePath));
    const real = await realpath(directory);

    if (real !== root && !real.startsWith(root + sep)) {
      throw new Error('Storage path escapes the root');
    }
  }

  private pathOf(key: string): string {
    assertSafeKey(key);

    return join(resolve(this.env.fileStoragePath), ...key.split('/'));
  }

  async put(key: string, buffer: Buffer): Promise<void> {
    const target = this.pathOf(key);
    const temp = `${target}.${process.pid}.${(this.tempCounter += 1)}.tmp`;

    await mkdir(dirname(target), { recursive: true });
    await this.assertInsideRoot(dirname(target));
    await writeFile(temp, buffer);
    await rename(temp, target);
  }

  private async statFile(key: string) {
    try {
      const path = this.pathOf(key);
      const link = await lstat(path);

      return link.isFile() ? await stat(path) : null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  }

  private async *walk(
    directory: string,
    start: string,
    root: string,
  ): AsyncIterable<StoredFileInfo> {
    let names: string[];

    try {
      names = await readdir(start);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }

      throw error;
    }

    for (const name of names.sort()) {
      const path = join(start, name);
      const info = await lstat(path);

      if (info.isDirectory()) {
        yield* this.walk(directory, path, root);
      } else if (info.isFile() && !name.endsWith('.tmp')) {
        yield {
          key: path
            .slice(root.length + 1)
            .split(sep)
            .join('/'),
          modifiedAt: info.mtime,
          size: info.size,
        };
      }
    }
  }
}
