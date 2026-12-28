import { decodeRoutineCursor, encodeRoutineCursor } from './index';

describe('RoutineCursor', () => {
  it('SHOULD round trip a cursor (accents included)', () => {
    const cursor = { id: 'r-1', key: 'cozinha ação' };

    expect(decodeRoutineCursor(encodeRoutineCursor(cursor))).toEqual(cursor);
  });

  it.each([
    '',
    '%%%',
    Buffer.from('[]').toString('base64url'),
    Buffer.from('{"k":1}').toString('base64url'),
  ])('SHOULD refuse the garbage cursor %p', (raw) => {
    expect(decodeRoutineCursor(raw)).toBeNull();
  });
});
