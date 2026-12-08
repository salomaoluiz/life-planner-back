import { mkdir, symlink, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

import { detectFileType, sha256Hex } from './detectFileType';
import { LocalFileStorage } from './index';
import { tempRoot } from './index.mocks';
import { IFileStorage } from './types';

async function read(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks);
}
async function setup() {
  const env = await tempRoot();

  return { env, storage: new LocalFileStorage(env) as IFileStorage };
}

describe('LocalFileStorage', () => {
  it('SHOULD put, read, check and delete a file (delete is idempotent)', async () => {
    const { storage } = await setup();
    const key = 'travel/bookings/2027/01/abc';

    await storage.put(key, Buffer.from('hello'), { contentType: 'text/plain' });

    const found = await storage.getStream(key);

    expect(found?.size).toBe(5);
    expect((await read(found!.stream)).toString()).toBe('hello');
    expect(await storage.exists(key)).toBe(true);

    await storage.delete(key);
    await storage.delete(key);

    expect(await storage.exists(key)).toBe(false);
    expect(await storage.getStream(key)).toBeNull();
  });

  it.each(['../x', '/abs/x', 'a\\b', 'A/B', 'a/../b', 'a//b', ''])(
    'SHOULD refuse the key %p',
    async (key) => {
      const { storage } = await setup();

      await expect(storage.put(key, Buffer.from('x'), { contentType: 'a/b' })).rejects.toThrow(
        'Invalid storage key',
      );
    },
  );

  it('SHOULD list the keys under a prefix without temporary files', async () => {
    const { env, storage } = await setup();

    await storage.put('travel/bookings/2027/01/a', Buffer.from('1'), { contentType: 'a/b' });
    await storage.put('travel/bookings/2027/02/b.thumb.webp', Buffer.from('22'), {
      contentType: 'a/b',
    });
    await storage.put('other/c', Buffer.from('3'), { contentType: 'a/b' });
    await writeFile(join(env.fileStoragePath, 'travel/bookings/2027/01/z.tmp'), 'x');

    const keys: string[] = [];

    for await (const item of storage.list('travel/bookings/')) {
      keys.push(item.key);
    }

    expect(keys).toEqual(['travel/bookings/2027/01/a', 'travel/bookings/2027/02/b.thumb.webp']);
  });

  it('SHOULD not write through a symlink that leaves the root', async () => {
    const { env, storage } = await setup();

    await mkdir(join(env.fileStoragePath, 'travel'), { recursive: true });
    await symlink(tmpdir(), join(env.fileStoragePath, 'travel/escape'));

    await expect(
      storage.put('travel/escape/x', Buffer.from('x'), { contentType: 'a/b' }),
    ).rejects.toThrow('Storage path escapes the root');
  });
});

describe('detectFileType', () => {
  it.each([
    ['pdf', Buffer.from('%PDF-1.4 rest')],
    ['jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])],
    ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])],
    ['webp', Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 0, 0, 0]), Buffer.from('WEBP')])],
  ])('SHOULD detect %s', (type, buffer) => {
    expect(detectFileType(buffer)).toBe(type);
  });

  it('SHOULD answer null for an executable AND an empty buffer', () => {
    expect(detectFileType(Buffer.from('MZ\x90\x00'))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });
});

describe('sha256Hex', () => {
  it('SHOULD hash a buffer as 64 hex characters', () => {
    expect(sha256Hex(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
