import sharp from 'sharp';

import { ImageProcessor } from './index';
import { jpegWithExif } from './index.mocks';

describe('ImageProcessor', () => {
  const processor = new ImageProcessor();

  it('SHOULD resize down, keep the format AND drop the EXIF block', async () => {
    const input = await jpegWithExif(4000, 3000);

    expect((await sharp(input).metadata()).exif).toBeDefined();

    const result = await processor.process(input, { maxSide: 2400 });
    const meta = await sharp(result.buffer).metadata();

    expect(result.contentType).toBe('image/jpeg');
    expect([result.width, result.height]).toEqual([2400, 1800]);
    expect([meta.width, meta.height]).toEqual([2400, 1800]);
    expect(meta.exif).toBeUndefined();
  });

  it('SHOULD never enlarge a small image', async () => {
    const result = await processor.process(await jpegWithExif(300, 200), { maxSide: 2400 });

    expect([result.width, result.height]).toEqual([300, 200]);
  });

  it('SHOULD make a webp thumbnail of at most the side', async () => {
    const thumb = await processor.thumbnail(await jpegWithExif(1000, 500), 320);
    const meta = await sharp(thumb).metadata();

    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([320, 160]);
  });

  it('SHOULD throw for bytes that are not an image', async () => {
    await expect(
      processor.process(Buffer.from('not an image'), { maxSide: 100 }),
    ).rejects.toThrow();
  });
});
