import {
  buildKeys,
  contentTypeFor,
  exceedsBookingLimit,
  initialName,
  isImage,
  normalizeName,
  quotaState,
  wouldExceedQuota,
} from './index';

describe('AttachmentRules', () => {
  it('SHOULD build keys without user data', () => {
    expect(buildKeys('abc', new Date('2027-04-02T10:00:00Z'))).toEqual({
      storageKey: 'travel/bookings/2027/04/abc',
      thumbKey: 'travel/bookings/2027/04/abc.thumb.webp',
    });
  });

  it('SHOULD map the extension to the content type AND tell images from PDFs', () => {
    expect(contentTypeFor('pdf')).toBe('application/pdf');
    expect(contentTypeFor('jpg')).toBe('image/jpeg');
    expect(isImage('pdf')).toBe(false);
    expect(isImage('webp')).toBe(true);
  });

  it.each([
    ['  Ingresso Torre de Belém ', 'Ingresso Torre de Belém'],
    ['a'.repeat(120), 'a'.repeat(120)],
    ['', null],
    ['   ', null],
    ['a'.repeat(121), null],
    ['a/b', null],
    ['a\\b', null],
    ['a\nb', null],
  ])('SHOULD normalize the name %p to %p', (raw, expected) => {
    expect(normalizeName(raw)).toBe(expected);
  });

  it('SHOULD use the file name without the extension as the initial name', () => {
    expect(initialName('IMG_4821.jpg')).toBe('IMG_4821');
    expect(initialName('a.b.pdf')).toBe('a.b');
    expect(initialName(`${'x'.repeat(200)}.png`)).toHaveLength(120);
    expect(initialName('C:\\fakepath\\voucher.pdf')).toBe('voucher');
    expect(initialName(undefined)).toBeNull();
    expect(initialName('.pdf')).toBe('.pdf');
    expect(initialName('')).toBeNull();
  });

  it('SHOULD warn at or above the percent AND detect a crossed limit', () => {
    expect(quotaState(799, 1000, 80).warn).toBe(false);
    expect(quotaState(800, 1000, 80)).toEqual({ limitBytes: 1000, usedBytes: 800, warn: true });
    expect(wouldExceedQuota(900, 100, 1000)).toBe(false);
    expect(wouldExceedQuota(900, 101, 1000)).toBe(true);
    expect(exceedsBookingLimit(9, 10)).toBe(false);
    expect(exceedsBookingLimit(10, 10)).toBe(true);
  });
});
