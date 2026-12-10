import { Injectable } from '@nestjs/common';
import sharp from 'sharp';

import { IImageProcessor, ProcessedImage } from './types';

const CONTENT_TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

// Spec 152 FR 8: the only place that imports `sharp`.
@Injectable()
export class ImageProcessor implements IImageProcessor {
  async process(buffer: Buffer, options: { maxSide: number }): Promise<ProcessedImage> {
    const pipeline = sharp(buffer).rotate().resize({
      fit: 'inside',
      height: options.maxSide,
      width: options.maxSide,
      withoutEnlargement: true,
    });
    const format = (await sharp(buffer).metadata()).format;

    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') {
      throw new Error('Unsupported image format');
    }

    // No `withMetadata`: sharp drops EXIF, XMP and IPTC by default; the output is converted to sRGB.
    const srgb = pipeline.toColourspace('srgb');
    const encoded = {
      jpeg: () => srgb.jpeg({ quality: 80 }),
      png: () => srgb.png(),
      webp: () => srgb.webp({ quality: 80 }),
    }[format]();
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      contentType: CONTENT_TYPES[format],
      height: info.height,
      width: info.width,
    };
  }

  async thumbnail(buffer: Buffer, side: number): Promise<Buffer> {
    return sharp(buffer)
      .rotate()
      .resize({ fit: 'inside', height: side, width: side, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
  }
}
