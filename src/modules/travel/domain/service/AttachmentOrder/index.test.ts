import { isCompleteOrder } from './index';

describe('AttachmentOrder', () => {
  it('SHOULD accept the same ids in any order', () => {
    expect(isCompleteOrder(['a', 'b'], ['b', 'a'])).toBe(true);
  });

  it.each([[['a']], [['a', 'b', 'c']], [['a', 'a']], [['a', 'x']]])('SHOULD refuse %p', (ids) => {
    expect(isCompleteOrder(['a', 'b'], ids)).toBe(false);
  });
});
