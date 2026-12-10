import sharp from 'sharp';

// A real JPEG with EXIF (GPS) metadata, `width`x`height`, for the processor tests.
function imageProcessorSpies() {
  return { process: jest.fn(), thumbnail: jest.fn() };
}
async function jpegWithExif(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { background: '#336699', channels: 3, height, width } })
    .withExif({ IFD0: { Copyright: 'someone' }, IFD3: { GPSLatitudeRef: 'N' } })
    .jpeg()
    .toBuffer();
}

export { imageProcessorSpies, jpegWithExif };
